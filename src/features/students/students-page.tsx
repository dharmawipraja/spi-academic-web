import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, useRouteContext } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-button'
import { ImportDialog } from '@/components/import-dialog'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import { downloadBlob } from '@/lib/download'
import { apiFilter, useListSearch } from '@/lib/list-search'
import { FACETS } from '@/lib/student-filter'
import { BulkStatusDialog } from './bulk-status-dialog'
import { STUDENT_COLUMNS, type Student } from './student-table'
import { StudentFormDialog } from './student-form-dialog'
import { TotalsBar } from './totals-bar'

const PAGE_SIZE = 50
const route = getRouteApi('/_auth/manajemen/mahasiswa')
type Dialog = { kind: 'form'; student?: Student } | { kind: 'import' } | { kind: 'bulk' }
type Picked = { key: string; ids: Set<string>; all: boolean }

export function StudentsPage() {
  const qc = useQueryClient()
  const { me } = useRouteContext({ from: '/_auth' })
  // Staf Keuangan only looks students up and changes Total bayar and Sisa bayar
  const canManage = me.roles.includes('staf_akademik')
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), 'nim')
  const filterQuery = apiFilter(search)
  const query = { ...filterQuery, sort: list.sort, dir: list.dir, page: list.page, pageSize: PAGE_SIZE }
  const [dialog, setDialog] = useState<Dialog | null>(null)

  // Ticked rows belong to one search and filter, so changing either starts with none ticked
  const filterKey = JSON.stringify(filterQuery)
  const [picked, setPicked] = useState<Picked>({ key: filterKey, ids: new Set(), all: false })
  const selection: Picked = picked.key === filterKey ? picked : { key: filterKey, ids: new Set(), all: false }
  const select = (next: Partial<Picked>) => setPicked({ ...selection, ...next })
  const clearSelection = () => select({ ids: new Set(), all: false })

  const { data, isLoading, isError } = useQuery({
    queryKey: ['students', query],
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query } })),
    placeholderData: keepPreviousData,
  })

  const download = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.GET('/api/students/export', { params: { query: { ...filterQuery, sort: list.sort, dir: list.dir } }, parseAs: 'blob' })
      // The export documents no error body type, so the error is narrowed to the standard shape unwrap reads.
      return unwrap<Blob>({ data, error: error as Parameters<typeof unwrap>[0]['error'], response })
    },
    onSuccess: (blob) => downloadBlob(blob, 'database-mahasiswa.xlsx'),
    onError: (e) => toast.error(e.message),
  })

  const items = data?.items ?? []
  const filtering = list.text !== '' || FACETS.some((f) => search[f.key]?.length)
  const selectedCount = selection.all ? (data?.total ?? 0) : selection.ids.size
  const pageSelected = items.length > 0 && items.every((s) => selection.ids.has(s.id))
  const canSelectAll = !selection.all && pageSelected && !!data && data.total > items.length
  const toggleId = (id: string) => {
    const ids = new Set(selection.ids)
    if (!ids.delete(id)) ids.add(id)
    select({ ids })
  }
  const togglePage = (checked: boolean) => {
    const ids = new Set(selection.ids)
    for (const s of items) {
      if (checked) ids.add(s.id)
      else ids.delete(s.id)
    }
    select({ ids })
  }

  return (
    // From md up the page fills the window (5rem = the shell's top bar and padding) and only the table scrolls.
    <div className="flex flex-col gap-4 md:h-[calc(100svh-5rem)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Database Mahasiswa</h1>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
              Unduh Excel
            </Button>
            <Button variant="outline" onClick={() => setDialog({ kind: 'import' })}>
              Impor Excel
            </Button>
            <Button onClick={() => setDialog({ kind: 'form' })}>+ Tambah mahasiswa</Button>
          </div>
        )}
      </div>
      <Input className="max-w-xs" aria-label="Cari nama atau NIM" placeholder="Cari nama atau NIM" value={list.text} onChange={(e) => list.setText(e.target.value)} />
      <FilterBar facets={FACETS} counts={data?.facets} selected={search} onToggle={list.toggle} onClear={() => list.clearFilters(FACETS.map((f) => f.key))} />
      {data && <TotalsBar totals={data.totals} payment={search.payment ?? []} onPayment={(payment) => list.set({ payment })} />}
      <div className="relative flex min-h-0 flex-col md:flex-1">
        {isError && !data ? (
          <p className="text-sm text-destructive">Gagal memuat mahasiswa.</p>
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-md border py-10 text-sm text-muted-foreground">
            <p>Tidak ada mahasiswa yang cocok</p>
            {filtering && (
              <Button variant="outline" onClick={list.clearAll}>
                Hapus semua filter dan pencarian
              </Button>
            )}
          </div>
        ) : (
          <DataTable
            rows={items}
            rowKey={(s) => s.id}
            columns={STUDENT_COLUMNS}
            sort={list.sort}
            dir={list.dir}
            onSort={list.sortBy}
            onOpen={(s) => setDialog({ kind: 'form', student: s })}
            openId={dialog?.kind === 'form' ? dialog.student?.id : undefined}
            selection={canManage ? { ids: selection.ids, locked: selection.all, label: (s) => s.name, onToggle: toggleId, onTogglePage: togglePage } : undefined}
          />
        )}
        {/* Floats over the bottom of the table while rows are ticked, so the table never shifts. */}
        {selectedCount > 0 && (
          <div className="absolute inset-x-0 bottom-4 z-20 mx-auto flex w-fit flex-wrap items-center gap-2 rounded-lg border bg-popover px-4 py-2 text-sm shadow-lg">
            <span className="tabular-nums">{selectedCount} dipilih</span>
            {canSelectAll && (
              <Button variant="link" size="sm" onClick={() => select({ all: true })}>
                Pilih semua {data.total} hasil filter
              </Button>
            )}
            <Button size="sm" onClick={() => setDialog({ kind: 'bulk' })}>
              Ubah status
            </Button>
            <Button size="sm" variant="outline" onClick={clearSelection}>
              Batal
            </Button>
          </div>
        )}
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}
      {dialog?.kind === 'form' && <StudentFormDialog key={dialog.student?.id ?? 'new'} student={dialog.student} paymentOnly={!canManage} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'import' && (
        <ImportDialog
          title="Impor Excel"
          templatePath="/api/students/import-template"
          importPath="/api/students/import"
          templateFilename="template-database-mahasiswa.xlsx"
          successNoun="mahasiswa"
          onImported={() => qc.invalidateQueries({ queryKey: ['students'] })}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'bulk' && (
        <BulkStatusDialog
          target={selection.all ? { filter: filterQuery } : { ids: [...selection.ids] }}
          onDone={() => {
            clearSelection()
            setDialog(null)
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
