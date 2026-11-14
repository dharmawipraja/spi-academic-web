import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { TriangleAlertIcon } from 'lucide-react'
import { useState } from 'react'
import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-button'
import { Pager } from '@/components/pager'
import { SelectionBar } from '@/components/row-selection'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useRowSelection } from '@/hooks/use-row-selection'
import { STUDENT_COLUMNS, type Student } from '@/features/students/student-table'
import { apiFilter, useListSearch } from '@/lib/list-search'
import { api, unwrap } from '@/lib/api/client'
import { MAGANG_FACETS } from '@/lib/student-filter'
import { type Current, PlacementDialog } from './placement-dialog'

const PAGE_SIZE = 50
const route = getRouteApi('/_auth/manajemen/magang')
const SHOWN: readonly string[] = ['nim', 'name', 'jurusan', 'level', 'intakeYear', 'ojtPartner', 'supervisor']
const COLUMNS = STUDENT_COLUMNS.filter((c) => c.key && SHOWN.includes(c.key))

const TABS = [
  { view: undefined, status: 'training', label: 'Training' },
  { view: 'in_house', status: 'in_house', label: 'In house' },
] as const

// Staf Akademik places Training students: tick rows (or open one) to set the tempat OJT and dosen pembimbing.
// The In house tab starts magang: the same two fields, and the students become Training.
export function MagangPage() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), 'nim')
  const inHouse = search.view === 'in_house'
  const { view: _view, ...filters } = apiFilter(search)
  const filterQuery = { ...filters, status: [inHouse ? ('in_house' as const) : ('training' as const)] }
  const query = { ...filterQuery, sort: list.sort, dir: list.dir, page: list.page, pageSize: PAGE_SIZE }
  const [open, setOpen] = useState<{ students: Student[]; bulk: boolean } | null>(null)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['students', query],
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query } })),
    placeholderData: keepPreviousData,
  })
  const items = data?.items ?? []
  const total = data?.total ?? 0
  const selection = useRowSelection(JSON.stringify(filterQuery), items, (s) => s.id, total)
  const filtering = list.text !== '' || MAGANG_FACETS.some((f) => search[f.key]?.length)
  // The facet's count ignores the pembimbing filter itself, so it only reads right while that filter is off
  const unassigned = inHouse || search.supervisor?.length ? 0 : (data?.facets.supervisor.find((f) => f.value === 'none')?.count ?? 0)

  // A field starts filled only when every picked student shares its value and all of them are on this page
  const current = (students: Student[], count: number): Current => {
    if (students.length !== count || !students.length) return {}
    const same = (f: (s: Student) => string | null) => students.every((s) => f(s) === f(students[0]))
    return {
      ojtPartner: same((s) => s.ojtPartner?.id ?? null) ? students[0].ojtPartner : undefined,
      supervisor: same((s) => s.supervisor?.id ?? null) ? students[0].supervisor : undefined,
    }
  }
  const picked = selection.all ? [] : items.filter((s) => selection.ids.has(s.id))
  const count = open?.bulk ? selection.count : 1

  return (
    // From md up the page fills the window (5rem = the shell's top bar and padding) and only the table scrolls.
    <div className="flex flex-col gap-4 md:h-[calc(100svh-5rem)]">
      <div>
        <h1 className="text-xl font-semibold">Magang</h1>
        <p className="text-sm text-muted-foreground">
          {inHouse
            ? 'Pilih mahasiswa In house untuk mulai magang: atur tempat OJT dan dosen pembimbing, lalu statusnya otomatis menjadi Training.'
            : 'Mahasiswa berstatus Training. Pilih mahasiswa untuk mengatur tempat OJT dan dosen pembimbing. Untuk memulai magang mahasiswa In house, buka tab In house.'}
        </p>
      </div>
      <div className="flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => {
          // The status facet ignores the status filter, so both tabs get their count from either list
          const n = data?.facets.status.find((f) => f.value === t.status)?.count
          return (
            <Button key={t.status} role="tab" aria-selected={search.view === t.view} variant={search.view === t.view ? 'default' : 'outline'} size="sm" onClick={() => list.set({ view: t.view })}>
              {t.label}
              {n !== undefined && <span className="tabular-nums opacity-70">{n}</span>}
            </Button>
          )
        })}
      </div>
      <Input className="max-w-xs" aria-label="Cari nama atau NIM" placeholder="Cari nama atau NIM" value={list.text} onChange={(e) => list.setText(e.target.value)} />
      <FilterBar facets={MAGANG_FACETS} counts={data?.facets} selected={search} onToggle={list.toggle} onClear={() => list.clearFilters(MAGANG_FACETS.map((f) => f.key))} />
      {unassigned > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <TriangleAlertIcon className="size-4 shrink-0" />
          {unassigned} mahasiswa belum punya dosen pembimbing
          <Button variant="link" size="sm" className="h-auto p-0 text-inherit underline" onClick={() => list.set({ supervisor: ['none'] })}>
            Tampilkan
          </Button>
        </div>
      )}
      <div className="relative flex min-h-0 flex-col md:flex-1">
        {isError && !data ? (
          <p className="text-sm text-destructive">Gagal memuat mahasiswa.</p>
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-md border py-10 text-sm text-muted-foreground">
            <p>{filtering ? 'Tidak ada mahasiswa yang cocok' : `Belum ada mahasiswa berstatus ${inHouse ? 'In house' : 'Training'}`}</p>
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
            columns={COLUMNS}
            sort={list.sort}
            dir={list.dir}
            onSort={list.sortBy}
            onOpen={(s) => setOpen({ students: [s], bulk: false })}
            openId={open && !open.bulk ? open.students[0].id : undefined}
            selection={{ ids: selection.ids, locked: selection.all, label: (s) => s.name, onToggle: selection.toggle, onTogglePage: selection.togglePage }}
          />
        )}
        <SelectionBar selection={selection} total={total}>
          <Button size="sm" onClick={() => setOpen({ students: picked, bulk: true })}>
            {inHouse ? 'Mulai magang' : 'Atur penempatan'}
          </Button>
        </SelectionBar>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}
      {open && (
        <PlacementDialog
          target={open.bulk ? (selection.all ? { filter: filterQuery } : { ids: [...selection.ids] }) : { ids: [open.students[0].id] }}
          count={count}
          name={open.bulk ? undefined : open.students[0].name}
          current={current(open.students, count)}
          pickSupervisor
          startTraining={inHouse}
          onDone={() => {
            if (open.bulk) selection.clear()
            setOpen(null)
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}
