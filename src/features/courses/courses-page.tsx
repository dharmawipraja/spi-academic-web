import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTable } from '@/components/data-table'
import { ImportDialog } from '@/components/import-dialog'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import { useListSearch } from '@/hooks/use-list-search'
import { type Course, CourseFormDialog } from './course-form-dialog'

const PAGE_SIZE = 20
type Dialog = { kind: 'form'; course?: Course } | { kind: 'delete'; course: Course } | { kind: 'import' }
const route = getRouteApi('/_auth/manajemen/mata-kuliah')

export function CoursesPage() {
  const qc = useQueryClient()
  // Search, sort and page live in the URL, so a refresh or Back keeps them; with no sort the list goes by code
  const navigate = route.useNavigate()
  const search = route.useSearch()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), '')
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const params = { page: list.page, pageSize: PAGE_SIZE, search: search.q || undefined, sort: search.sort, dir: search.dir }
  const query = useQuery({
    queryKey: ['courses', params],
    queryFn: async () => unwrap(await api.GET('/api/courses', { params: { query: params } })),
    placeholderData: keepPreviousData,
  })
  const { data } = query
  const remove = useMutation({
    mutationFn: async (id: string) => unwrap(await api.DELETE('/api/courses/{id}', { params: { path: { id } } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['courses'] })
      qc.invalidateQueries({ queryKey: ['curriculum-packages'] })
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => setDialog(null),
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Mata Kuliah</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setDialog({ kind: 'import' })}>
            Impor
          </Button>
          <Button onClick={() => setDialog({ kind: 'form' })}>Tambah Mata Kuliah</Button>
        </div>
      </div>
      <Input className="max-w-xs" aria-label="Cari kode atau nama mata kuliah" placeholder="Cari kode atau nama mata kuliah" value={list.text} onChange={(e) => list.setText(e.target.value)} />
      <DataTable
        rows={data?.items ?? []}
        rowKey={(c) => c.id}
        sort={search.sort}
        dir={list.dir}
        onSort={list.sortBy}
        query={query}
        empty="Tidak ada mata kuliah."
        columns={[
          { key: 'code', label: 'Kode mata kuliah', cell: (c) => c.code },
          // English name first, the Bahasa Indonesia one under it (none until staff fill it in)
          {
            key: 'name',
            label: 'Nama',
            cell: (c) => (
              <div className="flex flex-col">
                <span>{c.name}</span>
                {c.nameIndonesian && <span className="text-sm text-muted-foreground">{c.nameIndonesian}</span>}
              </div>
            ),
          },
          { key: 'sks', label: 'SKS', cell: (c) => c.sks },
          // K = Kehadiran, T = Tugas, S = Sikap, P = Praktik, U = Ujian, each in percent
          {
            label: 'Bobot nilai',
            title: 'Kehadiran · Tugas · Sikap · Praktik · Ujian (%)',
            cell: (c) => <span className="tabular-nums">{`K ${c.weights.kehadiran} · T ${c.weights.tugas} · S ${c.weights.sikap} · P ${c.weights.praktik} · U ${c.weights.ujian}`}</span>,
          },
          {
            label: 'Aksi',
            cell: (c) => (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" aria-label={`Ubah ${c.code}`} onClick={() => setDialog({ kind: 'form', course: c })}>
                  Ubah
                </Button>
                <Button variant="outline" size="sm" aria-label={`Hapus ${c.code}`} onClick={() => setDialog({ kind: 'delete', course: c })}>
                  Hapus
                </Button>
              </div>
            ),
          },
        ]}
      />
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}

      {dialog?.kind === 'form' && <CourseFormDialog course={dialog.course} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Hapus mata kuliah?"
          description={`Mata kuliah ${dialog.course.code} - ${dialog.course.name} akan dihapus.`}
          confirmLabel="Hapus"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(dialog.course.id)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'import' && (
        <ImportDialog
          title="Impor Mata Kuliah"
          templatePath="/api/courses/import-template"
          importPath="/api/courses/import"
          templateFilename="template-mata-kuliah.xlsx"
          onImported={() => qc.invalidateQueries({ queryKey: ['courses'] })}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
