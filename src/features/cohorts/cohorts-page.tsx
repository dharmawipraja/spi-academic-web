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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useJurusan } from '@/features/master/lookups'
import { api, unwrap } from '@/lib/api/client'
import { LEVEL_LABELS, LEVELS, type Level } from '@/lib/labels'
import { useListSearch } from '@/lib/list-search'
import { type Cohort, CohortFormDialog } from './cohort-form-dialog'

const PAGE_SIZE = 20
type Dialog = { kind: 'form'; cohort?: Cohort } | { kind: 'delete'; cohort: Cohort } | { kind: 'import' }
const route = getRouteApi('/_auth/manajemen/kelas')

export function CohortsPage() {
  const qc = useQueryClient()
  const jurusan = useJurusan()
  // Filters and page live in the URL, so a refresh or Back keeps them; this list has no sort
  const navigate = route.useNavigate()
  const search = route.useSearch()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), '')
  const { jurusanId, level, year = '' } = search
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const params = { page: list.page, pageSize: PAGE_SIZE, jurusanId, level, intakeYear: /^\d{4}$/.test(year) ? Number(year) : undefined }
  const query = useQuery({
    queryKey: ['cohorts', params],
    queryFn: async () => unwrap(await api.GET('/api/cohorts', { params: { query: params } })),
    placeholderData: keepPreviousData,
  })
  const { data } = query
  const remove = useMutation({
    mutationFn: async (id: string) => unwrap(await api.DELETE('/api/cohorts/{id}', { params: { path: { id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cohorts'] }),
    onError: (e) => toast.error(e.message),
    onSettled: () => setDialog(null),
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Kelas</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setDialog({ kind: 'import' })}>
            Impor
          </Button>
          <Button onClick={() => setDialog({ kind: 'form' })}>Tambah Kelas</Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Select
          value={jurusanId ?? 'all'}
          onValueChange={(v) => list.set({ jurusanId: v === 'all' ? undefined : v })}
        >
          <SelectTrigger className="w-48" aria-label="Filter jurusan">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua jurusan</SelectItem>
            {jurusan.data?.items.map((j) => (
              <SelectItem key={j.id} value={j.id}>
                {j.code}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={level ?? 'all'}
          onValueChange={(v) => list.set({ level: v === 'all' ? undefined : (v as Level) })}
        >
          <SelectTrigger className="w-36" aria-label="Filter program">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua program</SelectItem>
            {LEVELS.map((l) => (
              <SelectItem key={l} value={l}>
                {LEVEL_LABELS[l]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          className="w-36"
          inputMode="numeric"
          maxLength={4}
          placeholder="Tahun masuk"
          aria-label="Filter tahun masuk"
          value={year}
          onChange={(e) => list.set({ year: e.target.value.trim() })}
        />
      </div>
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kelas</TableHead>
              <TableHead>Semester Berjalan</TableHead>
              <TableHead>Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.items.map((c) => (
              <TableRow key={c.id}>
                <TableCell>{c.name}</TableCell>
                <TableCell>{c.currentSemester}</TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'form', cohort: c })}>
                      Ubah
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'delete', cohort: c })}>
                      Hapus
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            <StateRow colSpan={3} query={query} empty="Tidak ada kelas." />
          </TableBody>
        </Table>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}

      {dialog?.kind === 'form' && <CohortFormDialog cohort={dialog.cohort} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Hapus kelas?"
          description={`Kelas ${dialog.cohort.name} akan dihapus.`}
          confirmLabel="Hapus"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(dialog.cohort.id)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'import' && (
        <ImportDialog
          title="Impor Kelas"
          templatePath="/api/cohorts/import-template"
          importPath="/api/cohorts/import"
          templateFilename="template-kelas.xlsx"
          onImported={() => qc.invalidateQueries({ queryKey: ['cohorts'] })}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
