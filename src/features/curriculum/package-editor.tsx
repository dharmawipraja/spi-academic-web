import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import type { Level } from '@/lib/labels'

export type PackageCourse = components['schemas']['CurriculumPackage']['courses'][number]

type Props = { jurusanId: string; level: Level; semester: number; courses: PackageCourse[]; onClose: () => void }

export function PackageEditor({ jurusanId, level, semester, courses: initial, onClose }: Props) {
  const qc = useQueryClient()
  const [courses, setCourses] = useState(initial)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 300)
    return () => clearTimeout(t)
  }, [searchInput])

  const { data } = useQuery({
    queryKey: ['courses', 'picker', search],
    queryFn: async () => unwrap(await api.GET('/api/courses', { params: { query: { search: search || undefined, pageSize: 20 } } })),
    enabled: search !== '',
  })
  const matches = data?.items.filter((c) => !courses.some((x) => x.id === c.id)) ?? []

  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.PUT('/api/curriculum-packages/{jurusanId}/{level}/{semester}', {
          params: { path: { jurusanId, level, semester } },
          body: { courseIds: courses.map((c) => c.id) },
        }),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['curriculum-packages'] })
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ubah Semester {semester}</DialogTitle>
        </DialogHeader>
        <ul className="flex flex-col gap-1 text-sm">
          {courses.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2">
              <span>
                {c.code} - {c.name} ({c.sks} SKS)
              </span>
              <Button variant="outline" size="sm" onClick={() => setCourses(courses.filter((x) => x.id !== c.id))}>
                Hapus
              </Button>
            </li>
          ))}
          {courses.length === 0 && <li className="text-muted-foreground">Belum ada mata kuliah.</li>}
        </ul>
        <Input placeholder="Cari mata kuliah untuk ditambahkan" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto text-sm">
          {matches.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2">
              <span>
                {c.code} - {c.name} ({c.sks} SKS)
              </span>
              <Button variant="outline" size="sm" onClick={() => setCourses([...courses, c])}>
                Tambah
              </Button>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
