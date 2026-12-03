import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatTanggal, todayWita } from '@/lib/format'
import { type SetupStep, startSummary, startWarnings } from '@/lib/semester-setup'

type Term = components['schemas']['Term']

/**
 * Mulai semester: what it starts with (a summary like a schedule's publish step), what isn't finished (a warning, never a
 * block: the owner's rule), and what changes. The running semester must be closed with Tutup semester first (TERM_NOT_CLOSED),
 * so while it is still open the dialog says so and can't start. Earlier terms it would close unstarted, and a start far
 * ahead, are named in red.
 */
export function StartDialog({ term, terms, running, steps, plan, offerings, withoutKelas, onClose }: {
  term: Term
  terms: Term[]
  running?: Term
  steps: SetupStep[]
  plan: components['schemas']['ClassPlanRow'][]
  offerings: components['schemas']['ClassOffering'][]
  withoutKelas: number
  onClose: () => void
}) {
  const qc = useQueryClient()
  const other = running && running.id !== term.id ? running : undefined
  const notClosed = other && !other.closed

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
  const warnings = startWarnings(term, terms, todayWita())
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
        {notClosed && (
          <div role="alert" className="rounded-md border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <b>{other.name} masih berjalan.</b> Tutup dulu semester itu lewat Tutup semester, baru {term.name} bisa dimulai.
          </div>
        )}
        {warnings.length > 0 && (
          <ul role="alert" className="list-disc rounded-md border border-destructive/50 bg-destructive/10 py-3 pr-3 pl-8 text-sm text-destructive">
            {warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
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
            <li>Dosen melihat jadwal {term.name} dan bisa mengisi absensi dan nilainya.</li>
            {other && !notClosed && <li>{other.name} yang sudah ditutup tidak lagi tampil sebagai semester yang berjalan, dan tidak bisa dimulai kembali.</li>}
          </ul>
        </div>
        {start.error instanceof ApiError && start.error.code === 'TERM_NOT_CLOSED' && (
          <p role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">{start.error.message}</p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={start.isPending} onClick={onClose}>Batal</Button>
          <Button disabled={start.isPending || notClosed} onClick={() => start.mutate()}>{start.isPending ? 'Memulai…' : 'Mulai semester'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
