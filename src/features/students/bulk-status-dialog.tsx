import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { MIN_DAY, pastDayError, todayWita } from '@/lib/format'
import { refreshStudentViews } from '@/lib/student-views'
import { useDebouncedJson } from '@/hooks/use-debounced'
import { BulkResultDialog } from '@/components/bulk-result-dialog'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { selectionAfter, summarizeBulk } from '@/lib/bulk-result'
import { type PickedStatus, bulkStatusBodies } from '@/lib/bulk-status'
import { STATUS_TONES, MANUAL_STATUSES, STUDENT_STATUS_LABELS, isAway } from '@/lib/labels'
import { SkippedList } from './skipped-list'

type Body = components['schemas']['BulkStatusBody']

// onPickSkipped: when some are skipped, those students become the page's selection; the dialog then closes without clearing it
export function BulkStatusDialog({ target, onDone, onPickSkipped, onClose }: { target: Body['target']; onDone: () => void; onPickSkipped: (ids: string[]) => void; onClose: () => void }) {
  const qc = useQueryClient()
  // Nothing picked at first: starting on the students' own status would say "0 akan berubah"
  const [picked, setPicked] = useState<PickedStatus>('')
  const [reason, setReason] = useState('')
  const [since, setSince] = useState(todayWita())
  // Who was skipped, shown once the change is saved; closing it ends the dialog
  const [result, setResult] = useState<ReturnType<typeof summarizeBulk> | null>(null)
  // Today or earlier (a later day would change the status today anyway), and from 2000 on (0202 is a typo), as the API checks
  const sinceProblem = pastDayError(since, 'Tanggal Sejak')
  const sinceError = sinceProblem && `${sinceProblem}.`
  const sinceOk = !sinceError
  // The preview asks for the same students, status and day as Simpan sends, so its count and its skipped list are Simpan's
  const { preview: asked, apply: body, missingReason } = bulkStatusBodies({ target, picked, reason, since })
  const counted = useDebouncedJson(asked)

  const preview = useQuery({
    queryKey: ['students-bulk-preview', counted],
    queryFn: async () => unwrap(await api.POST('/api/students/bulk-status/preview', { body: counted })),
    enabled: sinceOk,
    gcTime: 0,
  })
  const apply = useMutation({
    mutationFn: async (body: Body) => unwrap(await api.POST('/api/students/bulk-status', { body })),
    onSuccess: (r, { status }) => {
      refreshStudentViews(qc)
      // Partly skipped: the ticks become exactly the skipped students, so the next try reaches them
      if (r.skipped.length) {
        onPickSkipped(selectionAfter(r))
        return setResult(summarizeBulk(r))
      }
      toast.success(`${r.changed} mahasiswa diubah menjadi ${STUDENT_STATUS_LABELS[status]}`)
      onDone()
    },
    onError: (e) => toast.error(e.message),
  })

  const data = preview.data

  if (result) {
    return (
      <BulkResultDialog heading="Ubah status perkuliahan" summary={result} onClose={onClose} />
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
                setPicked(v as PickedStatus)
                // A Cuti reason is not a Keluar reason, as in the status dialog
                setReason('')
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
          {picked && isAway(picked) && (
            <Field>
              <FieldLabel htmlFor="bulk-reason">Alasan</FieldLabel>
              <Input id="bulk-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
              {missingReason && <FieldDescription>Isi alasannya dulu: Cuti dan Keluar disimpan dengan alasan.</FieldDescription>}
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="bulk-since">Sejak</FieldLabel>
            <Input id="bulk-since" type="date" className="w-48" min={MIN_DAY} max={todayWita()} value={since} onChange={(e) => setSince(e.target.value)} aria-invalid={!sinceOk} />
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
                <>
                  <p className="text-sm">
                    {data.changing} mahasiswa akan berubah menjadi {STUDENT_STATUS_LABELS[picked]}
                  </p>
                  <SkippedList skipped={data.skipped} />
                </>
              )}
              {/* Only the status changes here; a reason or day of someone already in it is changed on their own record */}
              {picked && data.byStatus.some((b) => b.status === picked) && (
                <p className="text-sm text-muted-foreground">
                  Yang sudah berstatus {STUDENT_STATUS_LABELS[picked]} tidak diubah{isAway(picked) ? ', alasan dan tanggalnya tetap' : ''}. Ubah lewat data mahasiswanya bila perlu.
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
          {preview.isError && <p className="text-sm text-destructive">Gagal memuat pratinjau.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={apply.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button disabled={!body || !data || JSON.stringify(counted) !== JSON.stringify(asked) || data.changing === 0 || apply.isPending || missingReason || !sinceOk} onClick={() => body && apply.mutate(body)}>
            {picked ? `Ubah ke ${STUDENT_STATUS_LABELS[picked]} untuk ${data?.changing ?? 0} mahasiswa` : 'Ubah status'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
