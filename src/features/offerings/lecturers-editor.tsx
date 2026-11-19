import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { useDebounced } from '@/lib/use-debounced'

type Lecturer = components['schemas']['ClassOffering']['lecturers'][number]

export function LecturersEditor({ offeringId, initial }: { offeringId: string; initial: Lecturer[] }) {
  const qc = useQueryClient()
  const [chosen, setChosen] = useState(initial)
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput.trim())

  const { data } = useQuery({
    // Its own key part: ['lecturers', 'all' | 'active'] is the pickers' list, which a search for "all" would otherwise read
    queryKey: ['lecturers', 'search', search],
    queryFn: async () => unwrap(await api.GET('/api/lecturers', { params: { query: { search: search || undefined, pageSize: 10 } } })),
  })
  const save = useMutation({
    mutationFn: async () =>
      unwrap(await api.PUT('/api/class-offerings/{id}/lecturers', { params: { path: { id: offeringId } }, body: { userIds: chosen.map((l) => l.id) } })),
    onSuccess: () => {
      toast.success('Dosen disimpan')
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
    },
    onError: (e) => toast.error(e.message),
  })
  const candidates = data?.items.filter((l) => !chosen.some((c) => c.id === l.id)) ?? []

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-medium">Dosen</h2>
      <div className="flex flex-wrap gap-2">
        {chosen.length === 0 && <span className="text-sm text-muted-foreground">Belum ada dosen.</span>}
        {chosen.map((l) => (
          <Badge key={l.id} variant="secondary">
            {l.name}
            <button type="button" aria-label={`Hapus dosen ${l.name}`} onClick={() => setChosen(chosen.filter((c) => c.id !== l.id))}>
              <X />
            </button>
          </Badge>
        ))}
      </div>
      <Input aria-label="Cari dosen" placeholder="Cari dosen" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {candidates.map((l) => (
          <Button key={l.id} variant="outline" size="sm" aria-label={`Tambah dosen ${l.name}`} onClick={() => setChosen([...chosen, { id: l.id, name: l.name }])}>
            {l.name}
          </Button>
        ))}
      </div>
      <div>
        <Button disabled={save.isPending} onClick={() => save.mutate()}>
          Simpan
        </Button>
      </div>
    </section>
  )
}
