import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-button'
import { ImportDialog } from '@/components/import-dialog'
import { Pager } from '@/components/pager'
import { SelectionBar } from '@/components/row-selection'
import { LoginActivationDialog } from './login-activation-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useActionOutcome } from '@/hooks/use-action-outcome'
import { useRowSelection } from '@/hooks/use-row-selection'
import { api, unwrap } from '@/lib/api/client'
import { useExcelDownload } from '@/hooks/use-excel-download'
import type { StudentStatus } from '@/lib/labels'
import { apiFilter } from '@/lib/list-search'
import { useListSearch } from '@/hooks/use-list-search'
import { FACETS, MORE_FACETS, notLulus, paymentTab } from '@/lib/student-filter'
import { refreshStudentViews } from '@/lib/student-views'
import { AlumniDialog } from './alumni-dialog'
import { BulkStatusDialog } from './bulk-status-dialog'
import { LIST_COLUMNS } from './student-table'
import { TotalsBar } from './totals-bar'
import { useCanChange } from '@/hooks/use-can-change'

const PAGE_SIZE = 50
const route = getRouteApi('/_auth/manajemen/mahasiswa/')
type Dialog = { kind: 'import' } | { kind: 'prior' } | { kind: 'bulk' } | { kind: 'alumni' } | { kind: 'login' }

export function StudentsPage() {
  const qc = useQueryClient()
  const canEdit = useCanChange()
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), 'nim')
  const filterQuery = apiFilter(search)
  const query = { ...filterQuery, sort: list.sort, dir: list.dir, page: list.page, pageSize: PAGE_SIZE }
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const { data, isLoading, isError, error, refetch, isFetching, isPlaceholderData } = useQuery({
    queryKey: ['students', query],
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query } })),
    placeholderData: keepPreviousData,
  })
  // The filter counts and the Lunas tiles follow the search and filters only, so a page turn or a sort doesn't ask again
  const counts = useQuery({
    queryKey: ['students', 'facets', filterQuery],
    queryFn: async () => unwrap(await api.GET('/api/students/facets', { params: { query: filterQuery } })),
    placeholderData: keepPreviousData,
  })

  const download = useExcelDownload('database-mahasiswa.xlsx', () => api.GET('/api/students/export', { params: { query: { ...filterQuery, search: list.flush(), sort: list.sort, dir: list.dir } }, parseAs: 'blob' }))

  const items = data?.items ?? []
  // Ticked rows can sit on other pages, so remember every status seen
  const seen = useRef(new Map<string, StudentStatus>())
  // oxlint-disable-next-line react/refs -- a cache of fetched rows, written the same way by any render (a discarded one included)
  for (const s of items) seen.current.set(s.id, s.status)
  const filtering = list.text !== '' || FACETS.some((f) => search[f.key]?.length)
  const selection = useRowSelection(JSON.stringify(filterQuery), items, (s) => s.id, data?.total ?? 0)
  // Status alumni's result: the ticks become the skipped entries, with the result dialog when there are any (spec §8)
  const outcome = useActionOutcome(selection.pick)
  // What a bulk action reaches: every row the filters match when all are ticked, else the ticked rows
  const target = selection.all ? { filter: filterQuery } : { ids: [...selection.ids] }

  return (
    // From md up the page fills the window (5rem = the shell's top bar and padding) and only the table scrolls.
    // SAK-62: search and filters share a row and payment is a tab row over the table, so more rows fit
    <div className="flex flex-col gap-3 md:h-[calc(100svh-5rem)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Mahasiswa</h1>
        {/* Pimpinan reads the list: no download, import, adding or ticking rows (the API refuses them too) */}
        {canEdit && <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
            Unduh Excel
          </Button>
          <Button variant="outline" onClick={() => setDialog({ kind: 'import' })}>
            Impor Excel
          </Button>
          <Button variant="outline" onClick={() => setDialog({ kind: 'prior' })}>
            Impor nilai sebelum sistem
          </Button>
          <Button asChild>
            <Link to="/manajemen/mahasiswa/baru" search={true}>
              + Tambah mahasiswa
            </Link>
          </Button>
        </div>}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <Input className="w-full sm:w-64" aria-label="Cari nama atau NIM" placeholder="Cari nama atau NIM" value={list.text} onChange={(e) => list.setText(e.target.value)} />
        <div className="flex flex-col gap-2">
          {/* A single Pembayaran pick shows as the active tab, so it gets no chip; two or more (from Filter lain) match no tab and keep theirs */}
          <FilterBar facets={FACETS} counts={counts.data?.facets} selected={search} onToggle={list.toggle} onClear={() => list.clearFilters(FACETS.map((f) => f.key))} more={MORE_FACETS} chipless={paymentTab(search.payment) ? ['payment'] : []} />
        </div>
      </div>
      {counts.data && <TotalsBar totals={counts.data.totals} payment={search.payment ?? []} onPayment={(payment) => list.set({ payment })} />}
      {/* While another filter or page loads, the rows shown are the old one's: a tick there would be filed under the new
          filter and could change a student who isn't in the list being looked at (as the Magang page) */}
      <div className="relative flex min-h-0 flex-col md:flex-1" inert={isPlaceholderData}>
        {isError && !data ? (
          <div role="alert" className="flex flex-col items-center gap-3 rounded-md border py-10 text-sm">
            <p className="text-destructive">Data mahasiswa gagal dimuat. {error.message}</p>
            <Button variant="outline" disabled={isFetching} onClick={() => refetch()}>
              Coba lagi
            </Button>
          </div>
        ) : isLoading ? (
          <div className="flex flex-col gap-2 rounded-md border p-2">
            <span role="status" className="sr-only">Memuat...</span>
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-8" />
            ))}
          </div>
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
            columns={LIST_COLUMNS}
            sort={list.sort}
            dir={list.dir}
            onSort={list.sortBy}
            onOpen={(s) => navigate({ to: '/manajemen/mahasiswa/$id', params: { id: s.id }, search: true })}
            selection={canEdit ? { ids: selection.ids, locked: selection.all, label: (s) => s.name, onToggle: selection.toggle, onTogglePage: selection.togglePage } : undefined}
          />
        )}
        <SelectionBar selection={selection} total={data?.total ?? 0}>
          <Button size="sm" onClick={() => setDialog({ kind: 'bulk' })}>
            Ubah status perkuliahan
          </Button>
          <Button size="sm" onClick={() => setDialog({ kind: 'alumni' })}>
            Ubah status alumni
          </Button>
          <Button size="sm" onClick={() => setDialog({ kind: 'login' })}>
            Aktifkan akun login
          </Button>
        </SelectionBar>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} unit="data program" />}
      {dialog?.kind === 'import' && (
        <ImportDialog
          title="Impor Excel"
          templatePath="/api/students/import-template"
          importPath="/api/students/import"
          templateFilename="template-database-mahasiswa.xlsx"
          successNoun="mahasiswa"
          onImported={() => refreshStudentViews(qc)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'prior' && (
        <ImportDialog
          title="Impor nilai sebelum sistem"
          templatePath="/api/students/prior-grades/import-template"
          importPath="/api/students/prior-grades/import"
          templateFilename="template-nilai-sebelum-sistem.xlsx"
          successNoun="nilai"
          onImported={() => refreshStudentViews(qc)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'alumni' && (
        <AlumniDialog
          target={target}
          count={selection.all ? (data?.total ?? 0) : selection.ids.size}
          notLulus={
            selection.all
              ? // Only this filter's counts: while they load the dialog warns of nobody, and the result still names who was skipped
                counts.data && !counts.isPlaceholderData
                ? notLulus({ total: data?.total ?? 0, statusFilter: search.status, statusCounts: counts.data.facets.status })
                : undefined
              : // oxlint-disable-next-line react/refs -- reads the cache this same render filled above
                notLulus({ statuses: [...selection.ids].map((id) => seen.current.get(id) ?? '') })
          }
          onDone={(r, words) => {
            setDialog(null)
            outcome.report(r, words, { fromTicks: true })
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {outcome.dialog}
      {dialog?.kind === 'login' && (
        <LoginActivationDialog
          target={target}
          onPickSkipped={selection.pick}
          onDone={() => {
            selection.clear()
            setDialog(null)
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'bulk' && (
        <BulkStatusDialog
          target={target}
          onPickSkipped={selection.pick}
          onDone={() => {
            selection.clear()
            setDialog(null)
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
