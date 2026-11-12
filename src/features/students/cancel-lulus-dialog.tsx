import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import type { Student } from './student-table'

const BACK_TO = [
  { value: 'in_house', label: 'In house' },
  { value: 'training', label: 'Training' },
] as const

// For a laporan uploaded by mistake: the student goes back to a status and the laporan to the Drive trash
export function CancelLulusDialog({ student, onDone, onClose }: { student: Student; onDone: () => void; onClose: () => void }) {
  const qc = useQueryClient()
  const [backTo, setBackTo] = useState<'in_house' | 'training'>('training')
  const cancel = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/graduation-candidates/cancel-lulus', { body: { studentProfileId: student.id, backTo } })),
    onSuccess: () => {
      toast.success(`Lulus ${student.name} dibatalkan`)
      qc.invalidateQueries({ queryKey: ['students'] })
      onDone()
    },
  })
  return (
    <Dialog open onOpenChange={(open) => !open && !cancel.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Batalkan lulus?</DialogTitle>
          <DialogDescription>Laporan akhir {student.name} dihapus dari daftar wisuda dan dipindah ke sampah Google Drive.</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel>Kembalikan ke</FieldLabel>
          <div role="group" aria-label="Kembalikan ke" className="flex gap-2">
            {BACK_TO.map((o) => (
              <Button key={o.value} type="button" size="sm" variant={backTo === o.value ? 'default' : 'outline'} aria-pressed={backTo === o.value} onClick={() => setBackTo(o.value)}>
                {o.label}
              </Button>
            ))}
          </div>
          {cancel.error && (
            <FieldDescription role="alert" className="text-destructive">
              {cancel.error.message}
            </FieldDescription>
          )}
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={cancel.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="button" variant="destructive" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
            Batalkan lulus
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
