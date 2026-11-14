import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { joinNames, todayWita } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, ApiError, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { STATUS_TONES, MANUAL_STATUSES, STUDENT_STATUS_LABELS } from '@/lib/labels'

type Body = components['schemas']['BulkStatusBody']

// Refusals that name the students in the way: a second current record, Training without tempat OJT and pembimbing, or a pembimbing who has left
const isConflict = (e: unknown) => e instanceof ApiError && (e.code === 'ANOTHER_PROFILE_ACTIVE' || e.code === 'SAME_PROGRAM' || e.code === 'PLACEMENT_REQUIRED' || e.code === 'NOT_A_LECTURER')

export function BulkStatusDialog({ target, onDone, onClose }: { target: Body['target']; onDone: () => void; onClose: () => void }) {
  const qc = useQueryClient()
  const [status, setStatus] = useState<(typeof MANUAL_STATUSES)[number]>('in_house')
  const [reason, setReason] = useState('')
  const [since, setSince] = useState(todayWita())
  // Cuti and Keluar are saved with their reason
  const away = status === 'cuti' || status === 'keluar'
  const counted = { target, status }
  const body: Body = { ...counted, ...(away ? { reason: reason.trim() } : {}), ...(since ? { since } : {}) }

  const preview = useQuery({
    queryKey: ['students-bulk-preview', counted],
    queryFn: async () => unwrap(await api.POST('/api/students/bulk-status/preview', { body: counted })),
    gcTime: 0,
  })
  const apply = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/students/bulk-status', { body })),
    onSuccess: ({ changed, skipped }) => {
      const lewati = skipped.length > 0 ? ` · ${skipped.length} Lulus dilewati: ${joinNames(skipped.map((k) => k.name))}` : ''
      toast.success(`${changed} mahasiswa diubah menjadi ${STUDENT_STATUS_LABELS[status]}${lewati}`)
      qc.invalidateQueries({ queryKey: ['students'] })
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
              value={status}
              onValueChange={(v) => {
                setStatus(v as typeof status)
                apply.reset()
              }}
            >
              <SelectTrigger id="bulk-status" className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MANUAL_STATUSES.map((s) => (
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
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="bulk-since">Sejak</FieldLabel>
            <Input id="bulk-since" type="date" className="w-48" value={since} onChange={(e) => setSince(e.target.value)} />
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
              <p className="text-sm">
                {data.changing} mahasiswa akan berubah menjadi {STUDENT_STATUS_LABELS[status]}
              </p>
              {/* Only the status changes here; a reason or day of someone already in it is changed on their own record */}
              {data.byStatus.some((b) => b.status === status) && (
                <p className="text-sm text-muted-foreground">
                  Yang sudah berstatus {STUDENT_STATUS_LABELS[status]} tidak diubah{away ? ', alasan dan tanggalnya tetap' : ''}. Ubah lewat data mahasiswanya bila perlu.
                </p>
              )}
            </>
          )}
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
          <Button disabled={!data || data.changing === 0 || apply.isPending || (away && !reason.trim())} onClick={() => apply.mutate()}>
            Ubah {data?.changing ?? 0} mahasiswa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
