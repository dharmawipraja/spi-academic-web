import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SupervisorField } from '@/features/magang/magang-dialog'
import { ApiError, api, unwrap } from '@/lib/api/client'
import { refreshStudentViews } from '@/lib/student-views'
import type { Student } from './student-table'

// Urungkan unggah laporan (a laporan on the wrong student, before Lulus or on an old Lulus the upload made) or Urungkan
// lulus (after Luluskan). The page picks the one that fits (lulusVia); the API says why in one cause when it refuses (a
// nilai still there, for one), and that message is shown as it is.
// An upload that ended a magang reopens it, and when its dosen is no longer active the same dialog asks for a replacement.
export function UndoLulusDialog({ student, onDone, onClose }: { student: Student; onDone: () => void; onClose: () => void }) {
  const qc = useQueryClient()
  const viaUnggah = student.graduation?.lulusVia !== 'luluskan'
  const title = viaUnggah ? 'Urungkan unggah laporan' : 'Urungkan lulus'
  const [supervisor, setSupervisor] = useState<string | null>(null)
  const undo = useMutation({
    mutationFn: async () => {
      if (viaUnggah) return unwrap(await api.POST('/api/magang/laporan/undo', { body: { studentProfileId: student.id, ...(supervisor && { supervisorId: supervisor }) } }))
      // One student: a skip is the refusal, with its one cause
      const r = unwrap(await api.POST('/api/magang/lulus/undo', { body: { ids: [student.id] } }))
      const [skip] = r.skipped
      if (skip) throw new Error(skip.message)
    },
    onSuccess: () => {
      toast.success(viaUnggah ? `Unggah laporan ${student.name} diurungkan` : `Lulus ${student.name} diurungkan`)
      refreshStudentViews(qc)
      onDone()
    },
  })
  const needsDosen = undo.error instanceof ApiError && undo.error.code === 'PEMBIMBING_TIDAK_AKTIF'
  return (
    <Dialog open onOpenChange={(open) => !open && !undo.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}?</DialogTitle>
          <DialogDescription>
            {viaUnggah
              ? `Laporan akhir ${student.name} dihapus${student.graduation ? ', begitu pula Lulus dan data wisudanya' : ''}. ${student.name} kembali berstatus Magang bila laporan ini yang mengakhiri magangnya, In house bila tidak.`
              : `Lulus ${student.name} dan data wisudanya dihapus. Laporan akhirnya tetap ada: ${student.name} kembali In house dan menunggu Luluskan.`}
          </DialogDescription>
        </DialogHeader>
        {undo.error && (
          <p role="alert" className="text-sm text-destructive">
            {undo.error.message}
          </p>
        )}
        {needsDosen && <SupervisorField label="Pilih dosen pembimbing pengganti" clears value={supervisor} onChange={setSupervisor} />}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={undo.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="button" variant="destructive" disabled={undo.isPending || (needsDosen && !supervisor)} onClick={() => undo.mutate()}>
            {title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
