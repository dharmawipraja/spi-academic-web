import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { api, unwrap } from '@/lib/api/client'
import { formatHariTanggal } from '@/lib/meetings'
import type { Meeting } from '@/lib/meetings'

/** Hapus pertemuan, from the Pertemuan list and Ubah pertemuan: gone for good, where Batalkan keeps it crossed out. */
export function DeleteMeetingDialog({ meeting, onDeleted, onClose }: { meeting: Meeting; onDeleted: () => void; onClose: () => void }) {
  const qc = useQueryClient()
  const remove = useMutation({
    mutationFn: async () => unwrap(await api.DELETE('/api/class-meetings/{id}', { params: { path: { id: meeting.id } } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['class-offerings'] })
      toast.success('Pertemuan dihapus')
      onDeleted()
    },
    onError: (e) => toast.error(e.message),
  })
  return (
    <ConfirmDialog
      title={`Hapus pertemuan ${formatHariTanggal(meeting.date)}?`}
      description={
        'Pertemuan ini hilang dari daftar dan Kalender, dan tidak bisa dikembalikan.' +
        (meeting.paired ? ' Menyimpan jadwal lagi tidak membuatnya kembali.' : '') +
        (meeting.cancelledReason ? '' : ' Kalau hanya tidak jadi diadakan, pilih Batalkan: pertemuannya tetap terlihat, dicoret.')
      }
      confirmLabel="Hapus"
      pending={remove.isPending}
      onConfirm={() => remove.mutate()}
      onClose={onClose}
    />
  )
}
