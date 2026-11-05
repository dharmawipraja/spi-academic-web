import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import { useDebounced } from '@/lib/use-debounced'

export function AddStudentDialog({ offeringId, onClose }: { offeringId: string; onClose: () => void }) {
  const qc = useQueryClient()
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput.trim())

  const { data, isLoading } = useQuery({
    queryKey: ['students', 'in_house', search],
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query: { search: search || undefined, status: ['in_house'], pageSize: 10 } } })),
  })
  const add = useMutation({
    mutationFn: async (studentProfileId: string) =>
      unwrap(await api.POST('/api/class-offerings/{id}/enrollments', { params: { path: { id: offeringId } }, body: { studentProfileId } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tambah Mahasiswa</DialogTitle>
        </DialogHeader>
        <Input aria-label="Cari mahasiswa" placeholder="Cari NIM atau nama" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
          {data?.items.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2">
              <span className="text-sm">
                {s.nim} {s.name}
                <span className="text-muted-foreground"> ({s.cohort?.name ?? '-'})</span>
              </span>
              <Button size="sm" disabled={add.isPending} aria-label={`Tambah ${s.nim}`} onClick={() => add.mutate(s.id)}>
                Tambah
              </Button>
            </li>
          ))}
          {(isLoading || data?.items.length === 0) && <li className="text-sm text-muted-foreground">{isLoading ? 'Memuat...' : 'Tidak ada mahasiswa.'}</li>}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
