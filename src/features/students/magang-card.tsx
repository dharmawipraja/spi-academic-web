import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Empty } from '@/components/detail-sections'
import { FileDownload } from '@/components/file-download'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SupervisorField, useMagangOutcome } from '@/features/magang/magang-dialog'
import { MAGANG_DIALOGS } from '@/features/magang/magang-dialogs'
import { NilaiDialog } from '@/features/magang/nilai-dialog'
import { TugasAkhirDialog, UndoTugasAkhirDialog } from '@/features/magang/tugas-akhir-dialog'
import { api, unwrap } from '@/lib/api/client'
import { MAGANG_UNDO_TITLES } from '@/lib/fix-options'
import { canFixMagang, dialogStart, type MagangAct, magangActions } from '@/lib/entry-actions'
import { formatTanggal } from '@/lib/format'
import { hasTugasAkhir } from '@/lib/labels'
import { type ExamProgress, type StudentHistory, examNilaiText, lamaText, nilaiPassed } from '@/lib/magang'
import { dayText, luluskanMissing, magangStatusLine } from '@/lib/student-record'
import { refreshStudentViews } from '@/lib/student-views'
import { FixMagangDialog } from './fix-magang-dialog'
import { GuardedButton } from './record-steps'
import { Rows, Shell } from './section-card'
import type { Student } from './student-table'
import { useCanChange } from '@/hooks/use-can-change'

type Magang = StudentHistory['magang'][number]
type Undo = NonNullable<StudentHistory['magangUndo']>

// The magang dialogs; Unggah laporan akhir is the page's (`onUpload`), Isi nilai and the tugas akhir this student's own
export type Open = Exclude<MagangAct, 'upload'>

// What each Urungkan says it does, in words. `place` and `previous` are the tempat magang of the step and the one before it.
type Ctx = { place: string; previous: string; date: string }
const UNDO: Record<Undo, { title: string; text: (name: string, c: Ctx) => string; done: string }> = {
  mulai: { title: MAGANG_UNDO_TITLES.mulai, text: (n, c) => `Hapus magang di ${c.place} (mulai ${c.date})? Riwayat tempat dan dosennya ikut terhapus, dan ${n} kembali In house.`, done: 'Mulai magang diurungkan' },
  pindah: { title: MAGANG_UNDO_TITLES.pindah, text: (n, c) => `Pindah ke ${c.place} (${c.date}) diurungkan: ${n} kembali ke ${c.previous}.`, done: 'Pindah tempat diurungkan' },
  kembali: { title: MAGANG_UNDO_TITLES.kembali, text: (n, c) => `Kembali dari ${c.place} (${c.date}) diurungkan: magangnya berjalan lagi dan ${n} kembali berstatus Magang.`, done: 'Kembali dari tempat magang diurungkan' },
  berhenti: { title: MAGANG_UNDO_TITLES.berhenti, text: (n, c) => `Berhenti magang di ${c.place} (${c.date}) diurungkan: magangnya berjalan lagi dan ${n} kembali berstatus Magang.`, done: 'Berhenti magang diurungkan' },
}

// A student's magang: where they are now, every magang with its places, and the last step to undo. The steps themselves
// are the dialogs of the Magang page.
// The page owns which magang dialog is open (`open`), so a Syarat lulus line can start it too, and the laporan dialog (`onUpload`)
export function MagangCard({ student: s, history, undo, periods, locked, open, onOpen, onUpload }: { student: Student; history: StudentHistory['magang']; undo: StudentHistory['magangUndo']; periods: StudentHistory['periods']; locked: boolean; open: Open | null; onOpen: (d: Open | null) => void; onUpload: () => void }) {
  const canEdit = useCanChange()
  const qc = useQueryClient()
  const outcome = useMagangOutcome()
  const [fixing, setFixing] = useState<{ place: Magang['places'][number]; magang: Magang; isFirst: boolean; isLast: boolean; isLatest: boolean } | null>(null)
  const [asking, setAsking] = useState(false)
  // Set when the undo came back skipped because the old dosen is no longer active: the same dialog then asks for another
  const [replace, setReplace] = useState<string | null>(null)
  const [supervisor, setSupervisor] = useState<string | null>(null)
  const ongoing = history.find((m) => m.endedAs === null)
  const latest = history[0]
  const place = ongoing?.places.at(-1)
  const lastPlace = latest?.places.at(-1)
  const undoing = undo && UNDO[undo]
  const laporan = s.magang.laporan
  // The step an Urungkan takes back: the place it began (Mulai, Pindah), or the end it recorded (Kembali, Berhenti)
  const step = latest && undo && { place: lastPlace?.partner.name ?? 'tempat magang', previous: latest.places.at(-2)?.partner.name ?? 'tempat magang sebelumnya', date: dayText(undo === 'mulai' ? latest.startedOn : undo === 'pindah' ? lastPlace?.from : latest.endedOn) }
  const fixable = canFixMagang(s.status)

  const closeUndo = () => {
    setAsking(false)
    setReplace(null)
    setSupervisor(null)
  }
  const undoMutation = useMutation({
    mutationFn: async ({ step, supervisorId }: { step: Undo; supervisorId?: string }) => unwrap(await api.POST('/api/magang/undo', { body: { ids: [s.id], step, ...(supervisorId && { supervisorId }) } })),
    onSuccess: (r, { step }) => {
      refreshStudentViews(qc)
      const needsDosen = r.skipped.find((k) => k.reason === 'PEMBIMBING_TIDAK_AKTIF')
      if (needsDosen) return setReplace(needsDosen.message)
      closeUndo()
      outcome.show(r, { title: UNDO[step].title, done: () => UNDO[step].done }, { name: s.name })
    },
    onError: (e) => {
      closeUndo()
      toast.error(e.message)
    },
  })

  // The same actions as this student's row on the Magang page. Luluskan waits here for both nilai and for kasir to show
  // lunas, and the status line says what is still missing (spec §5.5). The list keeps it pressable, since Luluskan reads
  // kasir again.
  const actions = (
    <div className="flex flex-wrap gap-2">
      {magangActions(s).map((a) =>
        a.action === 'luluskan' && luluskanMissing(s).length > 0 ? (
          canEdit && <Button key={a.action} type="button" size="sm" disabled>
            {a.label}
          </Button>
        ) : (
          <GuardedButton key={a.action} locked={locked} type="button" size="sm" variant={a.action === 'start' || a.action === 'luluskan' ? 'default' : a.action === 'undo_tugas_akhir' ? 'link' : 'outline'} onClick={() => (a.action === 'upload' ? onUpload() : onOpen(a.action))}>
            {a.label}
          </GuardedButton>
        ),
      )}
    </div>
  )
  const Dialog_ = open && open !== 'nilai' && open !== 'upload_tugas_akhir' && open !== 'undo_tugas_akhir' && MAGANG_DIALOGS[open]
  // An exam's nilai, red below the pass mark as on the Magang list, as Luluskan will skip it
  const exam = (n: ExamProgress | null) => <span className={n && n.average !== null && !nilaiPassed(n.average) ? 'text-destructive' : undefined}>{examNilaiText(n)}</span>
  // The counted magang's ujian laporan magang: the average of its three dosen, else how many are in, once the student is back from it. Read from the student, not the history: a D3 entry's
  // magang may be its D2 entry's (Naik program), with no history of its own.
  const nilai = s.magang.endedAs === 'kembali' && (s.magang.state === 'menunggu_laporan' || s.magang.state === 'tugas_akhir' || s.magang.state === 'menunggu_lunas' || s.status === 'lulus') && (
    <Rows
      rows={[
        { label: 'Nilai ujian laporan magang', value: exam(s.magang.ujianLaporan) },
      ]}
    />
  )
  // Who can't Isi nilai (Pimpinan; anyone after Lulus) still sees each dosen's result (audit, 2026-12-08)
  const viewNilai = nilai && (!canEdit || s.status === 'lulus') && (
    <Button type="button" size="sm" variant="link" className="h-auto w-fit px-0" onClick={() => onOpen('nilai')}>
      Lihat nilai
    </Button>
  )
  // D3's tugas akhir (SPI, 2026-12-01), once the laporan is in or anything of it is recorded
  const ta = hasTugasAkhir(s.level) ? s.tugasAkhir : null
  const tugasAkhir = ta && (laporan || ta.document || ta.nilai) && (
    <Rows
      rows={[
        {
          label: 'Tugas akhir',
          value: ta.document ? (
            <FileDownload label={`Unduh · diterima ${formatTanggal(ta.document.receivedOn)}`} fallbackName="tugas-akhir.pdf" load={() => api.GET('/api/students/{id}/tugas-akhir', { params: { path: { id: s.id } }, parseAs: 'blob' })} />
          ) : (
            'Belum diunggah'
          ),
        },
        { label: 'Nilai tugas akhir', value: exam(ta.nilai) },
      ]}
    />
  )

  // Newest magang first, then its places newest first
  const groups = history.map((m, i) => ({ m, n: history.length - i, isLatest: i === 0, lines: m.places.map((p, j) => ({ p, isFirst: j === 0, isLast: j === m.places.length - 1 })).reverse() }))
  return (
    <Shell title="Magang">
      {ongoing && place ? (
        <>
          <Rows
            rows={[
              { label: 'Tempat magang', value: place.partner.name },
              { label: 'Dosen pembimbing', value: ongoing.supervisor.name },
              { label: 'Mulai', value: ongoing.startedOn ? formatTanggal(ongoing.startedOn) : <Empty /> },
              { label: 'Lama', value: lamaText(ongoing.startedOn) },
            ]}
          />
          {actions}
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{magangStatusLine(s, history, periods)}</p>
          {nilai}
          {tugasAkhir}
          {viewNilai}
          {actions}
        </>
      )}

      {undoing && step && (
        <GuardedButton locked={locked} type="button" size="sm" variant="link" className="h-auto w-fit whitespace-normal px-0 text-left" onClick={() => setAsking(true)}>
          {undoing.title} {step.date}…
        </GuardedButton>
      )}

      {groups.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Riwayat</h3>
          {groups.map(({ m, n, isLatest, lines }) => (
            <div key={m.id} className="flex flex-col gap-1">
              <p className="text-sm font-medium wrap-break-word">
                {[`Magang ${n}`, m.supervisor.name, m.endedAs === 'kembali' ? `Kembali ${dayText(m.endedOn)}` : m.endedAs === 'berhenti' ? `Berhenti ${dayText(m.endedOn)}` : 'berjalan', isLatest && laporan && `laporan diterima ${dayText(laporan.receivedOn)}`].filter(Boolean).join(' · ')}
              </p>
              <ul className="flex flex-col gap-1 text-sm">
                {lines.map(({ p, isFirst, isLast }) => (
                  <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="min-w-0 wrap-break-word">
                      {p.partner.name} · {p.from ? formatTanggal(p.from) : 'Mulai belum diketahui'} – {p.to ? formatTanggal(p.to) : m.endedAs === null && isLast ? 'sekarang' : '–'}
                      {p.movedBy && ` · Dipindah oleh ${p.movedBy.name}`}
                    </span>
                    {fixable && (
                      <GuardedButton locked={locked} type="button" size="sm" variant="link" className="h-auto px-0" aria-label={`Perbaiki ${p.partner.name}`} onClick={() => setFixing({ place: p, magang: m, isFirst, isLast, isLatest })}>
                        Perbaiki
                      </GuardedButton>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {Dialog_ && (
        <Dialog_
          target={{ ids: [s.id] }}
          count={1}
          name={s.name}
          {...dialogStart(s)}
          onDone={(r) => {
            outcome.report(open!, r, { name: s.name })
            onOpen(null)
          }}
          onClose={() => onOpen(null)}
        />
      )}
      {open === 'nilai' && <NilaiDialog student={s} readOnly={!canEdit || s.status === 'lulus'} onClose={() => onOpen(null)} />}
      {open === 'upload_tugas_akhir' && <TugasAkhirDialog student={s} onClose={() => onOpen(null)} />}
      {open === 'undo_tugas_akhir' && <UndoTugasAkhirDialog student={s} onClose={() => onOpen(null)} />}
      {outcome.dialog}
      {fixing && <FixMagangDialog {...fixing} student={s} onClose={() => setFixing(null)} />}
      {asking && undoing && undo && step && (
        <Dialog
          open
          onOpenChange={(o) => {
            if (o || undoMutation.isPending) return
            closeUndo()
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{undoing.title}?</DialogTitle>
              <DialogDescription>{undoing.text(s.name, step)}</DialogDescription>
            </DialogHeader>
            {replace && (
              <>
                <p role="alert" className="text-sm text-destructive">
                  {replace}
                </p>
                <SupervisorField label="Pilih dosen pembimbing pengganti" clears value={supervisor} onChange={setSupervisor} />
              </>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={undoMutation.isPending}
                onClick={closeUndo}
              >
                Batal
              </Button>
              <Button type="button" variant="destructive" disabled={undoMutation.isPending || (!!replace && !supervisor)} onClick={() => undoMutation.mutate({ step: undo, ...(replace && supervisor && { supervisorId: supervisor }) })}>
                {undoing.title}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </Shell>
  )
}
