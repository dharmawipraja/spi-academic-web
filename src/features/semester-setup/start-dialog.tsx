import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import type { SetupStep } from '@/lib/semester-setup'

type Term = components['schemas']['Term']

export function StartDialog({ term, running, steps, onClose }: { term: Term; running?: Term; steps: SetupStep[]; onClose: () => void }) {
  const qc = useQueryClient()
  const start = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/terms/{id}/activate', { params: { path: { id: term.id } } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['terms'] })
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  // Warn, never block (the owner's rule): staff may start with steps 2-5 unfinished
  const missing = steps.slice(1, 5).filter((s) => !s.done)
  return (
    <ConfirmDialog
      title={`Mulai semester ${term.name}?`}
      description={[
        'Setelah dimulai, mahasiswa dan dosen bisa melihat jadwalnya.',
        running && running.id !== term.id ? `${running.name} yang sedang berjalan otomatis ditutup: kelas kuliah dan pesertanya tidak bisa diubah lagi.` : '',
        missing.length ? `Yang belum selesai: ${missing.map((s) => `${s.title} (${s.summary})`).join('; ')}. Tetap bisa dilanjutkan.` : '',
      ].filter(Boolean).join(' ')}
      confirmLabel="Mulai semester"
      pending={start.isPending}
      onConfirm={() => start.mutate()}
      onClose={onClose}
    />
  )
}
