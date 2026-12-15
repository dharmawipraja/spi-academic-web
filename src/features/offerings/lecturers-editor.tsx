import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'
import type { components } from '@/lib/api/schema'
import { dosenClashes } from '@/lib/schedule'
import { useDebounced } from '@/hooks/use-debounced'
import { DosenClashes } from './clash-warning'
import { toClashClass, useTermOfferings } from './use-term-offerings'

type Lecturer = components['schemas']['ClassOffering']['lecturers'][number]

// Dosen with this mata kuliah (courseId) on their list come first, marked "mengajar MK ini"
export function LecturersEditor({ offeringId, termId, courseId, initial }: { offeringId: string; termId: string; courseId: string; initial: Lecturer[] }) {
  const qc = useQueryClient()
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput.trim())

  const { data } = useQuery({
    // Its own key part: ['lecturers', 'all' | 'active'] is the pickers' list, which a search for "all" would otherwise read
    queryKey: ['lecturers', 'search', courseId, search],
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/lecturers', { params: { query: { search: search || undefined, courseId, page, pageSize: 100 } } }))),
  })
  // Every pick or removal is saved at once, so a chip on screen is always a dosen of the class
  const save = useMutation({
    mutationFn: async (next: Lecturer[]) =>
      unwrap(await api.PUT('/api/class-offerings/{id}/lecturers', { params: { path: { id: offeringId } }, body: { userIds: next.map((l) => l.id), before: initial.map((l) => l.id) } })),
    // Returned, so the save stays pending until the class is read again
    onSuccess: () => qc.invalidateQueries({ queryKey: ['class-offerings'] }),
    // On STALE_CLASS (someone changed the dosen since) the chips show the server's list again; a dosen switched off
    // meanwhile (NOT_A_LECTURER) drops out of the picker
    onError: (e) => {
      toast.error(e.message)
      void qc.invalidateQueries({ queryKey: ['class-offerings'] })
      void qc.invalidateQueries({ queryKey: ['lecturers'] })
    },
  })
  // The class's dosen as the server has them, or the list being saved while that is out
  const chosen = save.isPending ? save.variables : initial
  const candidates = data?.items.filter((l) => !chosen.some((c) => c.id === l.id)) ?? []
  // The term's other classes, so a dosen who already teaches at the same time shows here, as on the jadwal (SAK-102)
  const termClasses = useTermOfferings(termId)
  const clashes = dosenClashes((termClasses.data ?? []).filter((o) => !o.cancelled).map(toClashClass), offeringId, chosen)

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-medium">Dosen</h2>
      <div className="flex flex-wrap gap-2">
        {chosen.length === 0 && <span className="text-sm text-muted-foreground">Belum ada dosen.</span>}
        {chosen.map((l) => (
          <Badge key={l.id} variant="secondary" className="h-7 pr-0.5">
            {l.name}
            <button type="button" className="grid size-6 place-items-center rounded-full hover:bg-muted" disabled={save.isPending} aria-label={`Hapus dosen ${l.name}`} onClick={() => save.mutate(chosen.filter((c) => c.id !== l.id))}>
              <X />
            </button>
          </Badge>
        ))}
      </div>
      <DosenClashes clashes={clashes} />
      <Input aria-label="Cari dosen" placeholder="Cari dosen" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {candidates.map((l) => (
          <Button key={l.id} variant="outline" size="sm" disabled={save.isPending} aria-label={`Tambah dosen ${l.name}`} onClick={() => save.mutate([...chosen, { id: l.id, name: l.name }])}>
            {l.name}
            {l.teaches && <span className="text-xs text-muted-foreground">· mengajar MK ini</span>}
          </Button>
        ))}
        {data && candidates.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {search ? 'Dosen tidak ditemukan.' : 'Belum ada dosen lain.'} Dosen baru ditambahkan oleh Admin Sistem; daftarnya ada di halaman{' '}
            <Link to="/manajemen/pegawai" className="underline underline-offset-4">
              Dosen
            </Link>
            .
          </p>
        )}
      </div>
    </section>
  )
}
