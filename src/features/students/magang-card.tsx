import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { BulkResultDialog } from '@/components/bulk-result-dialog'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Empty } from '@/components/detail-sections'
import { ReturnDialog } from '@/features/magang/return-dialog'
import type { MagangAction, MagangDialogProps } from '@/features/magang/magang-dialog'
import { useMagangOutcome } from '@/features/magang/magang-dialog'
import { MoveDialog } from '@/features/magang/move-dialog'
import { StartDialog } from '@/features/magang/start-dialog'
import { SupervisorDialog } from '@/features/magang/supervisor-dialog'
import { api, unwrap } from '@/lib/api/client'
import { summarizeBulk } from '@/lib/bulk-result'
import { formatTanggal } from '@/lib/format'
import { type StudentHistory, lamaText } from '@/lib/magang'
import { FixMagangDialog } from './fix-magang-dialog'
import { GuardedButton } from './record-steps'
import { Rows, Shell } from './section-card'
import type { Student } from './student-table'

type Magang = StudentHistory['magang'][number]
type Undo = NonNullable<StudentHistory['magangUndo']>

const DIALOGS: Record<MagangAction, (p: MagangDialogProps) => React.ReactNode> = { start: StartDialog, finish: ReturnDialog, move: MoveDialog, supervisor: SupervisorDialog }

const UNDO: Record<Undo, { link: string; title: string; text: (name: string) => string; done: string }> = {
  mulai: { link: 'Urungkan mulai magang…', title: 'Urungkan mulai magang', text: (n) => `Magang ${n} yang baru dimulai dihapus, dan ${n} kembali In house.`, done: 'Mulai magang diurungkan' },
  pindah: { link: 'Urungkan pindah…', title: 'Urungkan pindah', text: (n) => `Pindah tempat terakhir ${n} diurungkan: ${n} kembali ke tempat magang sebelumnya.`, done: 'Pindah tempat diurungkan' },
  kembali: { link: 'Urungkan kembali dari tempat magang…', title: 'Urungkan kembali dari tempat magang', text: (n) => `Kembali dari tempat magang ${n} diurungkan: magangnya berjalan lagi dan ${n} kembali Training.`, done: 'Kembali dari tempat magang diurungkan' },
  berhenti: { link: 'Urungkan berhenti…', title: 'Urungkan berhenti', text: (n) => `Berhenti magang ${n} diurungkan: magangnya berjalan lagi dan ${n} kembali Training.`, done: 'Berhenti magang diurungkan' },
}

// A student's magang: where they are now, every place they were at, and the last step to undo. The steps themselves
// are the dialogs of the Magang page.
export function MagangCard({ student: s, history, undo, locked }: { student: Student; history: StudentHistory['magang']; undo: StudentHistory['magangUndo']; locked: boolean }) {
  const qc = useQueryClient()
  const outcome = useMagangOutcome()
  const [open, setOpen] = useState<MagangAction | null>(null)
  const [fixing, setFixing] = useState<{ place: Magang['places'][number]; magang: Magang; isFirst: boolean; isLast: boolean; isLatest: boolean } | null>(null)
  const [asking, setAsking] = useState(false)
  const [skipped, setSkipped] = useState<{ heading: string; summary: ReturnType<typeof summarizeBulk> } | null>(null)
  const ongoing = history.find((m) => m.endedAs === null)
  const place = ongoing?.places.at(-1)
  const undoing = undo && UNDO[undo]
  // The API refuses every Perbaiki once the entry is Lulus or Naik program (MAGANG_LOCKED)
  const fixable = s.status !== 'lulus' && s.status !== 'naik_program'

  const undoMutation = useMutation({
    mutationFn: async (step: Undo) => unwrap(await api.POST('/api/magang/undo', { body: { ids: [s.id], step } })),
    onSuccess: (r, step) => {
      for (const key of ['students', 'supervised-students', 'lecturers']) qc.invalidateQueries({ queryKey: [key] })
      setAsking(false)
      if (r.skipped.length) setSkipped({ heading: UNDO[step].title, summary: summarizeBulk(r, UNDO[step].title) })
      else if (!r.changed) toast.info('Tidak ada yang berubah')
      else toast.success(UNDO[step].done)
    },
    onError: (e) => {
      setAsking(false)
      toast.error(e.message)
    },
  })

  const button = (action: MagangAction, label: string, variant: 'default' | 'outline' = 'outline') => (
    <GuardedButton locked={locked} type="button" size="sm" variant={variant} onClick={() => setOpen(action)}>
      {label}
    </GuardedButton>
  )
  const Dialog = open && DIALOGS[open]

  // Newest first: the latest magang's last place leads
  const lines = history.flatMap((m) => m.places.map((p, i) => ({ m, p, isFirst: i === 0, isLast: i === m.places.length - 1 })).reverse())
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
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{s.magang.state === 'menunggu_laporan' ? 'Sudah kembali dari tempat magang, menunggu laporan akhir' : s.magang.state === 'menunggu_lunas' ? 'Laporan sudah masuk, menunggu biaya kuliah lunas' : s.status === 'in_house' ? 'Belum magang' : 'Tidak sedang magang'}</p>
          {s.status === 'in_house' && s.magang.state === 'belum' && <div className="flex">{button('start', 'Mulai magang', 'default')}</div>}
        </>
      )}

      {undoing && (
        <GuardedButton locked={locked} type="button" size="sm" variant="link" className="h-auto w-fit whitespace-normal px-0 text-left" onClick={() => setAsking(true)}>
          {undoing.link}
        </GuardedButton>
      )}

      {lines.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">Riwayat</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {lines.map(({ m, p, isFirst, isLast }) => {
              // A place that isn't the last of its magang ended in a Pindah
              const end = !isLast ? 'Pindah' : m.endedAs === 'kembali' ? 'Kembali' : m.endedAs === 'berhenti' ? 'Berhenti' : null
              return (
                <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="min-w-0 break-words">
                    {[p.partner.name, m.supervisor.name, `${p.from ? formatTanggal(p.from) : 'Mulai belum diketahui'} – ${p.to ? formatTanggal(p.to) : m.endedAs === null && isLast ? 'sekarang' : '–'}`, end].filter(Boolean).join(' · ')}
                  </span>
                  {fixable && (
                    <GuardedButton locked={locked} type="button" size="sm" variant="link" className="h-auto px-0" aria-label={`Perbaiki ${p.partner.name}`} onClick={() => setFixing({ place: p, magang: m, isFirst, isLast, isLatest: m.id === history[0]?.id })}>
                      Perbaiki
                    </GuardedButton>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {Dialog && (
        <Dialog
          target={{ ids: [s.id] }}
          count={1}
          name={s.name}
          current={{ ojtPartner: place?.partner, supervisor: ongoing?.supervisor, placeSince: place?.from }}
          onDone={(r) => {
            outcome.report(open!, r)
            setOpen(null)
          }}
          onClose={() => setOpen(null)}
        />
      )}
      {outcome.dialog}
      {fixing && <FixMagangDialog {...fixing} student={s} onClose={() => setFixing(null)} />}
      {asking && undoing && undo && <ConfirmDialog title={undoing.title} description={undoing.text(s.name)} confirmLabel={undoing.title} pending={undoMutation.isPending} onConfirm={() => undoMutation.mutate(undo)} onClose={() => setAsking(false)} />}
      {skipped && <BulkResultDialog heading={skipped.heading} summary={skipped.summary} onClose={() => setSkipped(null)} />}
    </Shell>
  )
}
