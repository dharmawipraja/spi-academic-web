import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'
import { useDebounced } from '@/hooks/use-debounced'

// Stays open for adding several; students already in the class (also on an earlier program's row) aren't offered: the
// API leaves them out (notInOffering), so a page of results is never all of them
export function AddStudentDialog({ offeringId, onClose }: { offeringId: string; onClose: () => void }) {
  const qc = useQueryClient()
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput.trim())

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['students', 'in_house', 'not-in', offeringId, search],
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/students', { params: { query: { search: search || undefined, status: ['in_house'], notInOffering: offeringId, page, pageSize: 100 } } }))),
    // The previous results stay while the next search loads, so the list doesn't flicker
    placeholderData: keepPreviousData,
  })
  const offered = data?.items ?? []
  const add = useMutation({
    mutationFn: async (studentProfileId: string) =>
      unwrap(await api.POST('/api/class-offerings/{id}/enrollments', { params: { path: { id: offeringId } }, body: { studentProfileId } })),
    onSuccess: (detail, id) => {
      const s = detail.students.find((x) => x.studentProfileId === id)
      toast.success(`${s ? `${s.name} (${s.nim})` : 'Mahasiswa'} ditambahkan`)
      // Returned, so the buttons stay off until the one added has left this list: a quick second click can't add them again
      return Promise.all([
        qc.invalidateQueries({ queryKey: ['class-offerings'] }),
        qc.invalidateQueries({ queryKey: ['students', 'in_house', 'not-in', offeringId] }),
      ])
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tambah Mahasiswa</DialogTitle>
          <DialogDescription>Mahasiswa In house dari kelas mana pun, misalnya untuk mengulang. Yang sudah mengambil mata kuliah ini di kelas lain semester ini ditolak.</DialogDescription>
        </DialogHeader>
        <Input aria-label="Cari mahasiswa" placeholder="Cari NIM atau nama" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
          {offered.map((s) => (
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
          {(isLoading || (data && offered.length === 0)) && <li className="text-sm text-muted-foreground">{isLoading ? 'Memuat...' : search ? 'Tidak ada mahasiswa In house yang cocok di luar kelas kuliah ini.' : 'Tidak ada lagi mahasiswa In house yang bisa ditambahkan ke kelas kuliah ini.'}</li>}
          {isFetching && !isLoading && <li className="sr-only">Memuat...</li>}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
