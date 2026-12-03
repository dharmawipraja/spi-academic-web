import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

type Term = components['schemas']['Term']

/** Tutup semester: the normal end of the running semester; dosen stop editing absensi, and nilai after 14 days (R5); Staf Akademik still can. */
export function CloseTermDialog({ term, open, onOpenChange }: { term: Term; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient()
  const close = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/terms/{id}/close', { params: { path: { id: term.id } } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['terms'] })
      // Their sheets turn read-only for dosen
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
      qc.invalidateQueries({ queryKey: ['my-teaching'] })
      toast.success(`Semester ${term.name} ditutup`)
      onOpenChange(false)
    },
    onError: (e) => toast.error(e.message),
  })

  const preview = useQuery({
    queryKey: ['terms', term.id, 'close-preview'],
    enabled: open,
    gcTime: 0,
    queryFn: async () => unwrap(await api.GET('/api/terms/{id}/close-preview', { params: { path: { id: term.id } } })),
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !close.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Tutup semester {term.name}?</DialogTitle>
          <DialogDescription>
            Setelah ditutup, dosen tidak bisa lagi mengubah absensi semester ini, dan nilainya hanya dalam 14 hari setelah ditutup. Staf Akademik masih bisa memperbaiki nilai kapan saja. Semester ini tetap tampil sampai semester berikutnya dimulai.
          </DialogDescription>
        </DialogHeader>
        {preview.isError ? (
          <p role="alert" className="text-sm text-destructive">Daftar nilai yang belum lengkap gagal dimuat.</p>
        ) : preview.data && !preview.data.incomplete.length ? (
          <p className="text-sm text-muted-foreground">Semua nilai sudah lengkap.</p>
        ) : preview.data ? (
          <ul className="max-h-60 overflow-y-auto rounded-md border p-3 text-sm">
            {preview.data.incomplete.map((r) => (
              <li key={r.offeringId} className="wrap-break-word">{r.kelas} · {r.course}: {r.missing} belum lengkap</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Memeriksa nilai…</p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={close.isPending} onClick={() => onOpenChange(false)}>Batal</Button>
          <Button disabled={close.isPending} onClick={() => close.mutate()}>{close.isPending ? 'Menutup…' : 'Tutup semester'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
