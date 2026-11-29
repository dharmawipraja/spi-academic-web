import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

type Term = components['schemas']['Term']

/** Tutup semester: the normal end of the running semester; dosen stop editing absensi and nilai, Staf Akademik still can. */
export function CloseTermDialog({ term, open, onOpenChange }: { term: Term; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient()
  const close = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/terms/{id}/close', { params: { path: { id: term.id } } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['terms'] })
      toast.success(`Semester ${term.name} ditutup`)
      onOpenChange(false)
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !close.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Tutup semester {term.name}?</DialogTitle>
          <DialogDescription>
            Setelah ditutup, dosen tidak bisa lagi mengubah absensi dan nilai semester ini. Staf Akademik masih bisa memperbaiki nilai. Semester ini tetap tampil sampai semester berikutnya dimulai.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={close.isPending} onClick={() => onOpenChange(false)}>Batal</Button>
          <Button disabled={close.isPending} onClick={() => close.mutate()}>{close.isPending ? 'Menutup…' : 'Tutup semester'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
