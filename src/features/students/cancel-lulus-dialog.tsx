import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, unwrap } from '@/lib/api/client'
import type { Student } from './student-table'

// For a laporan uploaded by mistake: the student goes back to the status before Lulus (Training when the laporan ended the
// magang, else In house; the API decides) and the laporan to the Drive trash
export function CancelLulusDialog({ student, onDone, onClose }: { student: Student; onDone: () => void; onClose: () => void }) {
  const qc = useQueryClient()
  const cancel = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/graduation-candidates/cancel-lulus', { body: { studentProfileId: student.id } })),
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
          <DialogDescription>
            {student.name} kembali ke status sebelum Lulus: Training bila laporan ini yang mengakhiri magangnya, In house bila tidak. Laporan akhirnya dihapus dari daftar wisuda dan dipindah ke sampah Google Drive.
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
            Batalkan lulus
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
