import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatTanggal, todayWita } from '@/lib/format'
import { type SetupStep, earlyStart, startSummary } from '@/lib/semester-setup'

type Term = components['schemas']['Term']
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/**
 * Mulai semester: what it starts with (a summary like a schedule's publish step), what isn't finished (a warning, never a
 * block: the owner's rule), and what it locks. Started before its own start date while another semester runs, it says how
 * early and how many of that semester's meetings would lose their absensi.
 */
export function StartDialog({ term, running, steps, plan, offerings, withoutKelas, onClose }: {
  term: Term
  running?: Term
  steps: SetupStep[]
  plan: components['schemas']['ClassPlanRow'][]
  offerings: components['schemas']['ClassOffering'][]
  withoutKelas: number
  onClose: () => void
}) {
  const qc = useQueryClient()
  const today = todayWita()
  const other = running && running.id !== term.id ? running : undefined
  const early = earlyStart(term, other, today)
  // The running semester's meetings from today to its end: these close with it. The range endpoint takes six weeks at a
  // time, so the rest of the semester is read in six-week pieces (a semester has at most five).
  const left = useQuery({
    queryKey: ['class-meetings', 'left', other?.id, today, early?.runningEnds],
    enabled: !!early && !!other && !!early.runningEnds && early.runningEnds >= today,
    queryFn: async () => {
      const items: components['schemas']['WeekMeeting'][] = []
      for (let from = today; from <= early!.runningEnds!; from = addDays(from, 42)) {
        const to = [early!.runningEnds!, addDays(from, 41)].sort()[0]
        items.push(...unwrap(await api.GET('/api/class-meetings', { params: { query: { termId: other!.id, from, to } } })).items)
      }
      return items
    },
  })
  const meetingsLeft = left.data ? new Set(left.data.filter((m) => !m.cancelledReason && m.date >= today).map((m) => m.id)).size : undefined

  const start = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/terms/{id}/activate', { params: { path: { id: term.id } } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['terms'] })
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
      toast.success(`Semester ${term.name} dimulai`)
      onClose()
    },
    // The running semester isn't closed yet: its message stays in the dialog, other errors are toasts
    onError: (e) => { if (!(e instanceof ApiError && e.code === 'TERM_NOT_CLOSED')) toast.error(e.message) },
  })

  const summary = startSummary(plan, offerings)
  const missing = [
    ...steps.filter((s) => s.key !== 'mulai' && !s.done).map((s) => `${s.title}: ${s.summary}`),
    ...(withoutKelas ? [`${withoutKelas} mahasiswa In house belum punya kelas`] : []),
  ]

  return (
    <Dialog open onOpenChange={(open) => !open && !start.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Mulai semester {term.name}?</DialogTitle>
          <DialogDescription>{term.startsOn ? `Tanggal mulainya ${formatTanggal(term.startsOn)}.` : 'Tanggal mulainya belum diisi.'}</DialogDescription>
        </DialogHeader>
        {early && (
          <div className="rounded-md border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <b>Terlalu cepat {early.days} hari.</b> {early.running} masih berjalan{early.runningEnds ? ` sampai ${formatTanggal(early.runningEnds)}` : ''}. Memulai sekarang menutup {early.running} hari ini
            {meetingsLeft === undefined ? '.' : meetingsLeft > 0 ? `: absensi ${meetingsLeft} pertemuan sisanya tidak bisa diisi lagi.` : '.'}
          </div>
        )}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-md border p-3 text-sm sm:grid-cols-4">
          {summary.map((r) => (
            <div key={r.label}>
              <dt className="text-muted-foreground">{r.label}</dt>
              <dd className="font-semibold tabular-nums">{r.value}</dd>
            </div>
          ))}
        </dl>
        {missing.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">Belum selesai (tetap bisa dimulai)</p>
            <ul className="mt-1 list-disc pl-5 text-amber-800 dark:text-amber-300">
              {missing.map((m) => <li key={m}>{m}</li>)}
            </ul>
          </div>
        )}
        <div className="text-sm">
          <p className="font-medium">Setelah dimulai</p>
          <ul className="mt-1 list-disc pl-5 text-muted-foreground">
            <li>Mahasiswa dan dosen melihat jadwal {term.name}.</li>
            {other && <li>{other.name} ditutup: kelas kuliah, peserta dan absensinya tidak bisa diubah lagi, dan semester itu tidak bisa dimulai kembali.</li>}
          </ul>
        </div>
        {start.error instanceof ApiError && start.error.code === 'TERM_NOT_CLOSED' && (
          <p role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">{start.error.message}</p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={start.isPending} onClick={onClose}>Batal</Button>
          <Button disabled={start.isPending} onClick={() => start.mutate()}>{start.isPending ? 'Memulai…' : early ? 'Tetap mulai sekarang' : 'Mulai semester'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
