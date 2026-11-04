import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ImportDialog } from '@/components/import-dialog'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { api, unwrap } from '@/lib/api/client'
import { type Course, CourseFormDialog } from './course-form-dialog'

const PAGE_SIZE = 20
type Dialog = { kind: 'form'; course?: Course } | { kind: 'delete'; course: Course } | { kind: 'import' }

export function CoursesPage() {
  const qc = useQueryClient()
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<Dialog | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [searchInput])

  const params = { page, pageSize: PAGE_SIZE, search: search || undefined }
  const { data, isLoading } = useQuery({
    queryKey: ['courses', params],
    queryFn: async () => unwrap(await api.GET('/api/courses', { params: { query: params } })),
    placeholderData: keepPreviousData,
  })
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
      <Input className="max-w-xs" placeholder="Cari kode atau nama" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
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
            {(isLoading || data?.items.length === 0) && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  {isLoading ? 'Memuat...' : 'Tidak ada mata kuliah.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}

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
