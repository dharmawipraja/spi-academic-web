import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, unwrap } from '@/lib/api/client'
import type { Student } from './student-table'

// Urungkan unggah laporan (a laporan on the wrong student) or Urungkan lulus (after a separate Luluskan): the student goes
// back to the status before Lulus; the API decides which and says why when it can't.
export function CancelLulusDialog({ student, onDone, onClose }: { student: Student; onDone: () => void; onClose: () => void }) {
  const qc = useQueryClient()
  const viaUnggah = student.graduation?.lulusVia !== 'luluskan'
  const title = viaUnggah ? 'Urungkan unggah laporan' : 'Urungkan lulus'
  const cancel = useMutation({
    mutationFn: async () => unwrap(await (viaUnggah ? api.POST('/api/magang/laporan/undo', { body: { studentProfileId: student.id } }) : api.POST('/api/magang/lulus/undo', { body: { studentProfileId: student.id } }))),
    onSuccess: () => {
      toast.success(`${title} ${student.name} berhasil`)
      qc.invalidateQueries({ queryKey: ['students'] })
      onDone()
    },
  })
  return (
    <Dialog open onOpenChange={(open) => !open && !cancel.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}?</DialogTitle>
          <DialogDescription>
            {student.name} kembali ke status sebelum Lulus: Training bila laporan ini yang mengakhiri magangnya, In house bila tidak. Laporan akhirnya dihapus dari daftar wisuda.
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
            {title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
