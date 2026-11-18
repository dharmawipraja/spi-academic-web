import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { BulkResultDialog } from '@/components/bulk-result-dialog'
import { Empty } from '@/components/detail-sections'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { LuluskanDialog } from '@/features/magang/luluskan-dialog'
import { ReturnDialog } from '@/features/magang/return-dialog'
import { type MagangAction, type MagangDialogProps, SupervisorField, useMagangOutcome } from '@/features/magang/magang-dialog'
import { MoveDialog } from '@/features/magang/move-dialog'
import { StartDialog } from '@/features/magang/start-dialog'
import { SupervisorDialog } from '@/features/magang/supervisor-dialog'
import { api, unwrap } from '@/lib/api/client'
import { summarizeBulk } from '@/lib/bulk-result'
import { formatTanggal } from '@/lib/format'
import { STUDENT_STATUS_LABELS } from '@/lib/labels'
import { type StudentHistory, lamaText } from '@/lib/magang'
import { syaratLulus } from '@/lib/student-record'
import { FixMagangDialog } from './fix-magang-dialog'
import { GuardedButton } from './record-steps'
import { Rows, Shell } from './section-card'
import type { Student } from './student-table'

type Magang = StudentHistory['magang'][number]
type Undo = NonNullable<StudentHistory['magangUndo']>

export type Open = MagangAction | 'luluskan'
const DIALOGS: Record<Open, (p: MagangDialogProps) => React.ReactNode> = { start: StartDialog, finish: ReturnDialog, move: MoveDialog, supervisor: SupervisorDialog, luluskan: LuluskanDialog }

const day = (d: string | null | undefined) => (d ? formatTanggal(d) : 'tanggal belum diketahui')

// What each Urungkan says it does, in words. `place` and `previous` are the tempat magang of the step and the one before it.
type Ctx = { place: string; previous: string; date: string }
const UNDO: Record<Undo, { title: string; text: (name: string, c: Ctx) => string; done: string }> = {
  mulai: { title: 'Urungkan mulai magang', text: (n, c) => `Hapus magang di ${c.place} (mulai ${c.date})? Riwayat tempat dan dosennya ikut terhapus, dan ${n} kembali In house.`, done: 'Mulai magang diurungkan' },
  pindah: { title: 'Urungkan pindah', text: (n, c) => `Pindah ke ${c.place} (${c.date}) diurungkan: ${n} kembali ke ${c.previous}.`, done: 'Pindah tempat diurungkan' },
  kembali: { title: 'Urungkan kembali dari tempat magang', text: (n, c) => `Kembali dari ${c.place} (${c.date}) diurungkan: magangnya berjalan lagi dan ${n} kembali Training.`, done: 'Kembali dari tempat magang diurungkan' },
  berhenti: { title: 'Urungkan berhenti', text: (n, c) => `Berhenti magang di ${c.place} (${c.date}) diurungkan: magangnya berjalan lagi dan ${n} kembali Training.`, done: 'Berhenti magang diurungkan' },
}

// A student's magang: where they are now, every magang with its places, and the last step to undo. The steps themselves
// are the dialogs of the Magang page.
// The page owns which magang dialog is open (`open`), so a Syarat lulus line can start it too, and the laporan dialog (`onUpload`)
export function MagangCard({ student: s, history, undo, periods, locked, open, onOpen, onUpload }: { student: Student; history: StudentHistory['magang']; undo: StudentHistory['magangUndo']; periods: StudentHistory['periods']; locked: boolean; open: Open | null; onOpen: (d: Open | null) => void; onUpload: () => void }) {
  const qc = useQueryClient()
  const outcome = useMagangOutcome()
  const [fixing, setFixing] = useState<{ place: Magang['places'][number]; magang: Magang; isFirst: boolean; isLast: boolean; isLatest: boolean } | null>(null)
  const [asking, setAsking] = useState(false)
  // Set when the undo came back skipped because the old dosen is no longer active: the same dialog then asks for another
  const [replace, setReplace] = useState<string | null>(null)
  const [supervisor, setSupervisor] = useState<string | null>(null)
  const [skipped, setSkipped] = useState<{ heading: string; summary: ReturnType<typeof summarizeBulk> } | null>(null)
  const ongoing = history.find((m) => m.endedAs === null)
  const latest = history[0]
  const place = ongoing?.places.at(-1)
  const lastPlace = latest?.places.at(-1)
  const undoing = undo && UNDO[undo]
  // The API refuses every Perbaiki once the entry is Lulus or Naik program (MAGANG_LOCKED)
  const fixable = s.status !== 'lulus' && s.status !== 'naik_program'
  const laporan = s.magang.laporan
  // The step an Urungkan takes back: the place it began (Mulai, Pindah), or the end it recorded (Kembali, Berhenti)
  const step = latest && undo && { place: lastPlace?.partner.name ?? 'tempat magang', previous: latest.places.at(-2)?.partner.name ?? 'tempat magang sebelumnya', date: day(undo === 'mulai' ? latest.startedOn : undo === 'pindah' ? lastPlace?.from : latest.endedOn) }
  // Berhenti: the Cuti or Keluar that stopped the magang began on its last day
  const berhenti = !ongoing && latest?.endedAs === 'berhenti' ? periods.find((p) => (p.status === 'cuti' || p.status === 'keluar') && p.startedOn === latest.endedOn)?.status : undefined
  const again = !ongoing && latest?.endedAs === 'berhenti' && s.status === 'in_house'
  const biaya = syaratLulus(s)[1]

  const closeUndo = () => {
    setAsking(false)
    setReplace(null)
    setSupervisor(null)
  }
  const invalidate = () => {
    for (const key of ['students', 'supervised-students', 'lecturers']) qc.invalidateQueries({ queryKey: [key] })
  }
  const undoMutation = useMutation({
    mutationFn: async ({ step, supervisorId }: { step: Undo; supervisorId?: string }) => unwrap(await api.POST('/api/magang/undo', { body: { ids: [s.id], step, ...(supervisorId && { supervisorId }) } })),
    onSuccess: (r, { step }) => {
      invalidate()
      const needsDosen = r.skipped.find((k) => k.reason === 'PEMBIMBING_TIDAK_AKTIF')
      if (needsDosen) return setReplace(needsDosen.message)
      closeUndo()
      if (r.skipped.length) setSkipped({ heading: UNDO[step].title, summary: summarizeBulk(r) })
      else if (!r.changed) toast.info('Tidak ada yang berubah')
      else toast.success(UNDO[step].done)
    },
    onError: (e) => {
      closeUndo()
      toast.error(e.message)
    },
  })

  const button = (action: Open, label: string, variant: 'default' | 'outline' = 'outline') => (
    <GuardedButton locked={locked} type="button" size="sm" variant={variant} onClick={() => onOpen(action)}>
      {label}
    </GuardedButton>
  )
  const uploadButton = (
    <GuardedButton locked={locked} type="button" size="sm" variant="outline" onClick={onUpload}>
      Unggah laporan akhir
    </GuardedButton>
  )
  const Dialog_ = open && DIALOGS[open]

  const statusLine = ongoing
    ? null
    : s.magang.state === 'menunggu_laporan'
      ? `Kembali ${day(latest?.endedOn)} · menunggu laporan akhir`
      : s.magang.state === 'menunggu_lunas'
        ? `Laporan diterima ${day(laporan?.receivedOn)} · ${biaya.text.replace(/^Biaya kuliah/, 'biaya kuliah')}`
        : latest?.endedAs === 'berhenti'
          ? `Magang berhenti${berhenti ? ` (${STUDENT_STATUS_LABELS[berhenti]})` : ''} ${day(latest.endedOn)}`
          : s.status === 'lulus' && laporan
            ? `Magang selesai · laporan diterima ${day(laporan.receivedOn)}`
            : s.status === 'in_house'
              ? 'Belum magang'
              : 'Tidak sedang magang'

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
          <div className="flex flex-wrap gap-2">
            {button('finish', 'Kembali dari tempat magang')}
            {button('move', 'Pindah tempat')}
            {button('supervisor', 'Ganti dosen pembimbing')}
            {uploadButton}
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{statusLine}</p>
          <div className="flex flex-wrap gap-2">
            {s.status === 'in_house' && s.magang.state === 'belum' && button('start', again ? 'Mulai magang lagi' : 'Mulai magang', 'default')}
            {s.magang.state === 'menunggu_laporan' && uploadButton}
            {s.magang.state === 'menunggu_lunas' && (
              // Enabled once kasir shows lunas; until then the line above says what is still owed
              biaya.mark === 'done' ? (
                <GuardedButton locked={locked} type="button" size="sm" onClick={() => onOpen('luluskan')}>
                  Luluskan
                </GuardedButton>
              ) : (
                <Button type="button" size="sm" disabled>
                  Luluskan
                </Button>
              )
            )}
          </div>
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
              <p className="text-sm font-medium break-words">
                {[`Magang ${n}`, m.supervisor.name, m.endedAs === 'kembali' ? `Kembali ${day(m.endedOn)}` : m.endedAs === 'berhenti' ? `Berhenti ${day(m.endedOn)}` : 'berjalan', isLatest && laporan && `laporan diterima ${day(laporan.receivedOn)}`].filter(Boolean).join(' · ')}
              </p>
              <ul className="flex flex-col gap-1 text-sm">
                {lines.map(({ p, isFirst, isLast }) => (
                  <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span className="min-w-0 break-words">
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
          again={open === 'start' && again}
          current={open === 'start' ? { ojtPartner: lastPlace?.partner, supervisor: latest?.supervisor } : { ojtPartner: place?.partner, supervisor: ongoing?.supervisor, placeSince: place?.from }}
          onDone={(r) => {
            outcome.report(open!, r)
            onOpen(null)
          }}
          onClose={() => onOpen(null)}
        />
      )}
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
                <SupervisorField label="Pilih dosen pembimbing pengganti" value={supervisor} onChange={setSupervisor} />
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
      {skipped && <BulkResultDialog heading={skipped.heading} summary={skipped.summary} onClose={() => setSkipped(null)} />}
    </Shell>
  )
}
