import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { FilterButton } from '@/components/filter-button'
import { ImportDialog } from '@/components/import-dialog'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import { downloadBlob } from '@/lib/download'
import { type FacetKey, FACETS, activeChips, clearFilters, emptyFilter, removeValue, toQuery, toggleValue } from '@/lib/student-filter'
import { useDebounced } from '@/lib/use-debounced'
import { BulkStatusDialog } from './bulk-status-dialog'
import { type Dir, type SortKey, type Student, StudentTable } from './student-table'
import { type Student as FormStudent, StudentFormDialog } from './student-form-dialog'
import { TotalsBar } from './totals-bar'

const PAGE_SIZE = 50
type Dialog = { kind: 'form'; student?: FormStudent } | { kind: 'import' } | { kind: 'bulk' }

export function StudentsPage() {
  const qc = useQueryClient()
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput.trim(), 300)
  const [facets, setFacets] = useState(emptyFilter)
  const [sort, setSort] = useState<SortKey>('nim')
  const [dir, setDir] = useState<Dir>('asc')
  const [page, setPage] = useState(1)
  const [ids, setIds] = useState<Set<string>>(new Set())
  const [allMatching, setAllMatching] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const state = { ...facets, search }
  const filterQuery = toQuery(state)
  const query = { ...filterQuery, sort, dir, page, pageSize: PAGE_SIZE }

  const clearSelection = () => {
    setIds(new Set())
    setAllMatching(false)
  }
  const changeFilter = (f: typeof facets) => {
    setFacets(f)
    setPage(1)
    clearSelection()
  }
  // A new search resets the page and selection, like any filter change.
  useEffect(() => {
    setPage(1)
    clearSelection()
  }, [search])

  const { data, isLoading, isError } = useQuery({
    queryKey: ['students', query, sort, dir, page],
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query } })),
    placeholderData: keepPreviousData,
  })

  const download = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.GET('/api/students/export', { params: { query: { ...filterQuery, sort, dir } }, parseAs: 'blob' })
      // The export documents no error body type, so the error is narrowed to the standard shape unwrap reads.
      return unwrap<Blob>({ data, error: error as Parameters<typeof unwrap>[0]['error'], response })
    },
    onSuccess: (blob) => downloadBlob(blob, 'database-mahasiswa.xlsx'),
    onError: (e) => toast.error(e.message),
  })

  const items = data?.items ?? []
  const chips = activeChips(state)
  const filtering = chips.length > 0 || search !== ''
  const clearAll = () => {
    setSearchInput('')
    changeFilter(clearFilters(emptyFilter))
  }
  const selectedCount = allMatching ? (data?.total ?? 0) : ids.size
  const pageSelected = items.length > 0 && items.every((s) => ids.has(s.id))
  const canSelectAll = !allMatching && pageSelected && !!data && data.total > items.length

  const onSort = (key: SortKey) => {
    if (key === sort) setDir(dir === 'asc' ? 'desc' : 'asc')
    else {
      setSort(key)
      setDir('asc')
    }
    setPage(1)
  }
  const toggleId = (id: string) =>
    setIds((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const togglePage = (checked: boolean) =>
    setIds((prev) => {
      const next = new Set(prev)
      for (const s of items) checked ? next.add(s.id) : next.delete(s.id)
      return next
    })
  const facetName = (key: FacetKey, value: string) => data?.facets[key].find((c) => c.value === value)?.label ?? FACETS.find((f) => f.key === key)!.name(value)

  return (
    // From md up the page fills the window (5rem = the shell's top bar and padding) and only the table scrolls.
    <div className="flex flex-col gap-4 md:h-[calc(100svh-5rem)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Database Mahasiswa</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
            Unduh Excel
          </Button>
          <Button variant="outline" onClick={() => setDialog({ kind: 'import' })}>
            Impor Excel
          </Button>
          <Button onClick={() => setDialog({ kind: 'form' })}>+ Tambah mahasiswa</Button>
        </div>
      </div>
      <Input
        className="max-w-xs"
        aria-label="Cari nama atau NIM"
        placeholder="Cari nama atau NIM"
        value={searchInput}
        onChange={(e) => setSearchInput(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        {FACETS.map((facet) => (
          <FilterButton
            key={facet.key}
            facet={facet}
            counts={data?.facets[facet.key] ?? []}
            selected={facets[facet.key]}
            onToggle={(value) => changeFilter(toggleValue(facets, facet.key, value))}
          />
        ))}
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map(({ key, value }) => (
            <button
              key={`${key}:${value}`}
              type="button"
              aria-label={`Hapus filter ${facetName(key, value)}`}
              className="inline-flex items-center gap-1 rounded-full border bg-muted px-2 py-0.5 text-xs"
              onClick={() => changeFilter(removeValue(facets, key, value))}
            >
              {facetName(key, value)}
              <XIcon className="size-3" />
            </button>
          ))}
          <Button variant="ghost" size="sm" onClick={() => changeFilter(clearFilters(facets))}>
            Hapus semua filter
          </Button>
        </div>
      )}
      {data && <TotalsBar totals={data.totals} payment={facets.payment} onPayment={(payment) => changeFilter({ ...facets, payment })} />}
      <div className="relative flex min-h-0 flex-col md:flex-1">
        {isError && !data ? (
          <p className="text-sm text-destructive">Gagal memuat mahasiswa.</p>
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-md border py-10 text-sm text-muted-foreground">
            <p>Tidak ada mahasiswa yang cocok</p>
            {filtering && (
              <Button variant="outline" onClick={clearAll}>
                Hapus semua filter dan pencarian
              </Button>
            )}
          </div>
        ) : (
          <StudentTable
            items={items}
            sort={sort}
            dir={dir}
            onSort={onSort}
            selected={allMatching ? new Set(items.map((s) => s.id)) : ids}
            locked={allMatching}
            onToggle={toggleId}
            onTogglePage={togglePage}
            onOpen={(s: Student) => setDialog({ kind: 'form', student: s })}
            openId={dialog?.kind === 'form' ? dialog.student?.id : undefined}
          />
        )}
        {/* Floats over the bottom of the table while rows are ticked, so the table never shifts. */}
        {selectedCount > 0 && (
          <div className="absolute inset-x-0 bottom-4 z-20 mx-auto flex w-fit flex-wrap items-center gap-2 rounded-lg border bg-popover px-4 py-2 text-sm shadow-lg">
            <span className="tabular-nums">{selectedCount} dipilih</span>
            {canSelectAll && (
              <Button variant="link" size="sm" onClick={() => setAllMatching(true)}>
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
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}
      {dialog?.kind === 'form' && <StudentFormDialog key={dialog.student?.id ?? 'new'} student={dialog.student} onClose={() => setDialog(null)} />}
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
          target={allMatching ? { filter: filterQuery } : { ids: [...ids] }}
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
