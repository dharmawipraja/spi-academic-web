import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { StateRow } from '@/components/data-table'
import { ImportDialog } from '@/components/import-dialog'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { api, unwrap } from '@/lib/api/client'
import { useListSearch } from '@/lib/list-search'
import { type Course, CourseFormDialog } from './course-form-dialog'

const PAGE_SIZE = 20
type Dialog = { kind: 'form'; course?: Course } | { kind: 'delete'; course: Course } | { kind: 'import' }
const route = getRouteApi('/_auth/manajemen/mata-kuliah')

export function CoursesPage() {
  const qc = useQueryClient()
  // Search and page live in the URL, so a refresh or Back keeps them; this list has no sort
  const navigate = route.useNavigate()
  const search = route.useSearch()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), '')
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const params = { page: list.page, pageSize: PAGE_SIZE, search: search.q || undefined }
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
      <Input className="max-w-xs" aria-label="Cari kode atau nama" placeholder="Cari kode atau nama" value={list.text} onChange={(e) => list.setText(e.target.value)} />
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kode</TableHead>
              <TableHead>Nama</TableHead>
              <TableHead>SKS</TableHead>
              <TableHead>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="cursor-help underline decoration-dotted">Bobot</span>
                    </TooltipTrigger>
                    <TooltipContent>Kehadiran/Tugas/Praktik/Ujian</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </TableHead>
              <TableHead>Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.items.map((c) => (
              <TableRow key={c.id}>
                <TableCell>{c.code}</TableCell>
                <TableCell>{c.name}</TableCell>
                <TableCell>{c.sks}</TableCell>
                <TableCell>{`${c.weights.kehadiran}/${c.weights.tugas}/${c.weights.praktik}/${c.weights.ujian}`}</TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'form', course: c })}>
                      Ubah
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'delete', course: c })}>
                      Hapus
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            <StateRow colSpan={5} query={query} empty="Tidak ada mata kuliah." />
          </TableBody>
        </Table>
      </div>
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
