import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, unwrap } from '@/lib/api/client'
import { BELUM_BAYAR_REASON, type Candidate } from '@/lib/graduation'
import { refreshStudentViews } from '@/lib/student-views'
import { ReasonDialog } from './reason-dialog'

/** Koreksi kehadiran for one student of a closed gelombang: Hadir becomes Tidak hadir, anything else becomes Hadir. A reason is required; the API's refusals show as they come. */
export function AttendanceFixDialog({ c, roundId, onClose }: { c: Candidate; roundId: string; onClose: () => void }) {
  const qc = useQueryClient()
  const hadir = c.outcome !== 'hadir'
  const fix = useMutation({
    mutationFn: async (reason: string) => unwrap(await api.POST('/api/graduation-rounds/{id}/attendance-fix', { params: { path: { id: roundId } }, body: { id: c.id, hadir, reason } })),
    onSuccess: () => {
      void refreshStudentViews(qc)
      toast.success(`Kehadiran ${c.name} dikoreksi: ${hadir ? 'Hadir' : 'Tidak hadir'}`, { duration: 6000 })
      onClose()
    },
    // The dialog stays open so the message can be read next to the reason
    onError: (e) => toast.error(e.message),
  })
  return (
    <ReasonDialog
      title="Koreksi kehadiran"
      description={
        hadir
          ? `${c.name} menjadi Hadir dan Sudah diwisuda.${c.outcome === 'tidak_ikut' ? (c.tidakIkutReason === BELUM_BAYAR_REASON ? ' Ini hanya bisa setelah biaya wisudanya ditandai dibayar.' : ' Ini hanya bisa bila biaya kuliahnya lunas: dicatat lunas oleh kasir, atau, bila kasir belum punya Total bayar, ditandai lunas di halaman mahasiswanya setelah keuangan mengonfirmasi.') : ''} Status Alumni tidak berubah.`
          : `${c.name} menjadi Tidak hadir dan menunggu gelombang wisuda berikutnya. Bila ada gelombang yang dibuka, ia ikut gelombang itu. Status Alumni tidak berubah.`
      }
      confirmLabel={`Koreksi kehadiran: ${c.name} menjadi ${hadir ? 'Hadir' : 'Tidak hadir'}`}
      placeholder="Contoh: hadir, tetapi lupa dicatat"
      pending={fix.isPending}
      onSubmit={(reason) => fix.mutate(reason)}
      onClose={onClose}
    />
  )
}
