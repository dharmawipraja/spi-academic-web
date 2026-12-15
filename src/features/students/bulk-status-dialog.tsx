import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { todayWita } from '@/lib/format'
import { refreshStudentViews } from '@/lib/student-views'
import { useDebounced } from '@/hooks/use-debounced'
import { BulkResultDialog } from '@/components/bulk-result-dialog'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, ApiError, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { selectionAfter, summarizeBulk } from '@/lib/bulk-result'
import { STATUS_TONES, MANUAL_STATUSES, STUDENT_STATUS_LABELS } from '@/lib/labels'

type Body = components['schemas']['BulkStatusBody']

// Refusals that name the students in the way (details.nims): a second current record, or a day before a Training
// student's current place began
const isConflict = (e: unknown) => e instanceof ApiError && (e.code === 'ANOTHER_PROFILE_ACTIVE' || e.code === 'SAME_PROGRAM' || e.code === 'BEFORE_MAGANG_START')

// onPickSkipped: when some are skipped, those students become the page's selection; the dialog then closes without clearing it
export function BulkStatusDialog({ target, onDone, onPickSkipped, onClose }: { target: Body['target']; onDone: () => void; onPickSkipped?: (ids: string[]) => void; onClose: () => void }) {
  const qc = useQueryClient()
  // Nothing picked at first: starting on the students' own status would say "0 akan berubah"
  const [picked, setStatus] = useState<(typeof MANUAL_STATUSES)[number] | ''>('')
  const status = picked || 'in_house'
  const [reason, setReason] = useState('')
  const [since, setSince] = useState(todayWita())
  // Who was skipped, shown once the change is saved; closing it ends the dialog
  const [result, setResult] = useState<ReturnType<typeof summarizeBulk> | null>(null)
  // Cuti and Keluar are saved with their reason
  const away = status === 'cuti' || status === 'keluar'
  const missingReason = !!picked && away && !reason.trim()
  // Today or earlier (a later day would change the status today anyway), and from 2000 on (0202 is a typo), as the API checks
  const sinceError = !since ? undefined : since < '2000-01-01' ? 'Tanggal Sejak paling awal 1 Januari 2000; periksa tahunnya.' : since > todayWita() ? 'Tanggal Sejak tidak boleh melewati hari ini.' : undefined
  const sinceOk = !sinceError
  // The preview gets exactly what the apply will get, so its count and its skipped list are the apply's
  const body: Body = { target, status, ...(away && reason.trim() ? { reason: reason.trim() } : {}), ...(since ? { since } : {}) }
  // Debounced by its text: the object is new on every render, and a new value restarted the timer (and re-rendered) forever
  const countedText = useDebounced(JSON.stringify(body))
  const counted = useMemo(() => JSON.parse(countedText) as Body, [countedText])

  const preview = useQuery({
    queryKey: ['students-bulk-preview', counted],
    queryFn: async () => unwrap(await api.POST('/api/students/bulk-status/preview', { body: counted })),
    enabled: sinceOk,
    gcTime: 0,
    // A conflict is shown in the dialog with its NIMs; only other failures toast
    meta: { errorToast: (e) => !isConflict(e) },
  })
  const apply = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/students/bulk-status', { body })),
    onSuccess: (r) => {
      refreshStudentViews(qc)
      // Partly skipped: the ticks become exactly the skipped students, so the next try reaches them
      if (r.skipped.length) {
        onPickSkipped?.(selectionAfter(r))
        return setResult(summarizeBulk(r))
      }
      toast.success(`${r.changed} mahasiswa diubah menjadi ${STUDENT_STATUS_LABELS[status]}`)
      onDone()
    },
    onError: (e) => {
      // The conflict is shown in the dialog with the NIMs, so skip the generic toast.
      if (!isConflict(e)) toast.error(e.message)
    },
  })

  const conflict = [apply.error, preview.error].find(isConflict) as ApiError | undefined
  const nims = (conflict?.details as { nims?: string[] } | undefined)?.nims ?? []
  const data = preview.data

  if (result) {
    return (
      <BulkResultDialog heading="Ubah status perkuliahan" summary={result} onClose={onPickSkipped ? onClose : onDone} />
    )
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !apply.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ubah status perkuliahan</DialogTitle>
          <DialogDescription>{data ? `${data.total} mahasiswa dipilih.` : 'Memuat...'}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <Field>
            <FieldLabel htmlFor="bulk-status">Status perkuliahan baru</FieldLabel>
            <Select
              value={picked}
              onValueChange={(v) => {
                setStatus(v as typeof status)
                // A Cuti reason is not a Keluar reason, as in the status dialog
                setReason('')
                apply.reset()
              }}
            >
              <SelectTrigger id="bulk-status" className="w-48">
                <SelectValue placeholder="Pilih status" />
              </SelectTrigger>
              <SelectContent>
                {MANUAL_STATUSES.filter((s) => s !== 'training').map((s) => (
                  <SelectItem key={s} value={s}>
                    {STUDENT_STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {away && (
            <Field>
              <FieldLabel htmlFor="bulk-reason">Alasan</FieldLabel>
              <Input id="bulk-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
              {missingReason && <FieldDescription>Isi alasannya dulu: Cuti dan Keluar disimpan dengan alasan.</FieldDescription>}
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="bulk-since">Sejak</FieldLabel>
            <Input id="bulk-since" type="date" className="w-48" min="2000-01-01" max={todayWita()} value={since} onChange={(e) => setSince(e.target.value)} aria-invalid={!sinceOk} />
            {sinceError && <FieldDescription className="text-destructive">{sinceError}</FieldDescription>}
          </Field>
          {data && (
            <>
              <ul className="flex flex-wrap gap-2">
                {data.byStatus.map((b) => (
                  <li key={b.status} className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONES[b.status]}`}>
                    {STUDENT_STATUS_LABELS[b.status]}: {b.count}
                  </li>
                ))}
              </ul>
              {picked && (
                <p className="text-sm">
                  {data.changing} mahasiswa akan berubah menjadi {STUDENT_STATUS_LABELS[status]}
                </p>
              )}
              {data.skipped.length > 0 && (
                <div className="text-sm">
                  <p>{data.skipped.length} mahasiswa dilewati:</p>
                  <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-muted-foreground">
                    {data.skipped.map((s) => (
                      <li key={s.id} className="wrap-break-word">
                        {s.nim} · {s.name}: {s.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {/* Only the status changes here; a reason or day of someone already in it is changed on their own record */}
              {picked && data.byStatus.some((b) => b.status === status) && (
                <p className="text-sm text-muted-foreground">
                  Yang sudah berstatus {STUDENT_STATUS_LABELS[status]} tidak diubah{away ? ', alasan dan tanggalnya tetap' : ''}. Ubah lewat data mahasiswanya bila perlu.
                </p>
              )}
            </>
          )}
          {picked === 'in_house' && (
            <p className="text-sm text-muted-foreground">
              Mahasiswa berstatus Magang dilewati; untuk yang sudah kembali dari tempat magang, pakai Kembali dari tempat magang di halaman{' '}
              <Link to="/manajemen/magang" className="underline">
                Magang
              </Link>
              .
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            Status Magang dimulai dengan Mulai magang di halaman{' '}
            <Link to="/manajemen/magang" search={{ list: 'belum' }} className="underline">
              Magang
            </Link>
            .
          </p>
          {preview.isError && !conflict && <p className="text-sm text-destructive">Gagal memuat pratinjau.</p>}
          {conflict && (
            <div role="alert" className="text-sm text-destructive">
              <p>{conflict.message}</p>
              {nims.length > 0 && <p className="mt-1 font-mono">{nims.join(', ')}</p>}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={apply.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button disabled={!picked || !data || JSON.stringify(counted) !== JSON.stringify(body) || data.changing === 0 || apply.isPending || missingReason || !sinceOk} onClick={() => apply.mutate()}>
            {picked ? `Ubah ke ${STUDENT_STATUS_LABELS[status]} untuk ${data?.changing ?? 0} mahasiswa` : 'Ubah status'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
