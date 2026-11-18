import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, unwrap } from '@/lib/api/client'
import { LEVEL_LABELS } from '@/lib/labels'
import type { Student } from './student-table'

// Undoes a Lanjut program pressed by mistake: this entry is removed and the earlier one is restored. The payment stays as it is.
export function CancelContinueDialog({ student, onDone, onClose }: { student: Student; onDone: (earlier: Student) => void; onClose: () => void }) {
  const qc = useQueryClient()
  const from = student.origin.fromLevel ? `${LEVEL_LABELS[student.origin.fromLevel]} ` : ''
  // A Lulus entry stays Lulus; a Naik program entry goes back to the status it had before (In house or Cuti)
  const back = student.origin.fromStatus === 'lulus' ? 'Lulus' : 'seperti sebelum Lanjut program'
  const cancel = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/students/{id}/cancel-continue', { params: { path: { id: student.id } } })),
    onSuccess: (earlier) => {
      toast.success(`Lanjut program ${student.name} dibatalkan`)
      // The cancelled entry is gone: refresh everything else, and drop its own queries so nothing asks the API for its id
      qc.invalidateQueries({ queryKey: ['students'], predicate: (q) => q.queryKey[1] !== student.id })
      qc.removeQueries({ queryKey: ['students', student.id] })
      onDone(earlier)
    },
  })
  return (
    <Dialog open onOpenChange={(open) => !open && !cancel.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Urungkan lanjut program?</DialogTitle>
          <DialogDescription>
            Data {LEVEL_LABELS[student.level]} {student.jurusan.code} dihapus dan data {from}{student.jurusan.code} kembali {back === 'Lulus' ? 'berstatus Lulus' : back}. Jika Total bayar diubah saat Lanjut program, perbaiki sendiri.
          </DialogDescription>
        </DialogHeader>
        {cancel.error && (
          <p role="alert" className="text-sm text-destructive">
            {cancel.error.message}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={cancel.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="button" variant="destructive" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
            Urungkan lanjut program
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
