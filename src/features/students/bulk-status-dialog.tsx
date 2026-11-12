import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { joinNames } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, ApiError, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { STATUS_TONES, MANUAL_STATUSES, STUDENT_STATUS_LABELS } from '@/lib/labels'

type Body = components['schemas']['BulkStatusBody']

export function BulkStatusDialog({ target, onDone, onClose }: { target: Body['target']; onDone: () => void; onClose: () => void }) {
  const qc = useQueryClient()
  const [status, setStatus] = useState<(typeof MANUAL_STATUSES)[number]>('in_house')
  const body: Body = { target, status }

  const preview = useQuery({
    queryKey: ['students-bulk-preview', body],
    queryFn: async () => unwrap(await api.POST('/api/students/bulk-status/preview', { body })),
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
      if (!(e instanceof ApiError && e.code === 'ANOTHER_PROFILE_ACTIVE')) toast.error(e.message)
    },
  })

  const conflict = [apply.error, preview.error].find((e) => e instanceof ApiError && e.code === 'ANOTHER_PROFILE_ACTIVE') as ApiError | undefined
  const nims = (conflict?.details as { nims?: string[] } | undefined)?.nims ?? []
  const data = preview.data

  return (
    <Dialog open onOpenChange={(open) => !open && !apply.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ubah status mahasiswa</DialogTitle>
          <DialogDescription>{data ? `${data.total} mahasiswa dipilih.` : 'Memuat...'}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v as typeof status)
              apply.reset()
            }}
          >
            <SelectTrigger aria-label="Status baru" className="w-48">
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
          <Button disabled={!data || data.changing === 0 || apply.isPending} onClick={() => apply.mutate()}>
            Ubah {data?.changing ?? 0} mahasiswa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
