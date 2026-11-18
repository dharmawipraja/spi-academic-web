import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { type ComponentType, useState } from 'react'
import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-button'
import { Pager } from '@/components/pager'
import { SelectionBar } from '@/components/row-selection'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { UploadLaporanDialog } from '@/features/graduation/upload-laporan-dialog'
import type { Student } from '@/features/students/student-table'
import { useRowSelection } from '@/hooks/use-row-selection'
import { api, unwrap } from '@/lib/api/client'
import { apiFilter, useListSearch } from '@/lib/list-search'
import { MAGANG_LISTS, type MagangList, type MagangTarget } from '@/lib/magang'
import { MAGANG_FACETS, type STUDENT_SORTS } from '@/lib/student-filter'
import { FinishDialog } from './finish-dialog'
import { magangColumns, ROW_ACTIONS, type RowAction } from './magang-columns'
import { type MagangAction, type MagangDialogProps, useMagangOutcome } from './magang-dialog'
import { MoveDialog } from './move-dialog'
import { StartDialog } from './start-dialog'
import { SupervisorDialog } from './supervisor-dialog'

const PAGE_SIZE = 50
const route = getRouteApi('/_auth/manajemen/magang')

// Belum: the oldest intake first, most likely due. Sedang: the earliest Mulai first, so the longest Lama. Menunggu: the
// earliest Kembali first, so the longest wait. An unknown date sorts last.
const DEFAULT_SORT: Record<MagangList, (typeof STUDENT_SORTS)[number]> = { belum: 'intakeYear', sedang: 'magangStartedOn', menunggu_laporan: 'magangEndedOn', menunggu_lunas: 'magangEndedOn' }
const DIALOGS: Record<MagangAction, ComponentType<MagangDialogProps>> = { start: StartDialog, finish: FinishDialog, move: MoveDialog, supervisor: SupervisorDialog }

// Staf Akademik's magang lists: tick rows, or open a row's menu, to start, finish or move a magang, change the
// pembimbing, or upload the laporan akhir
export function MagangPage() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const current: MagangList = search.list ?? 'sedang'
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), DEFAULT_SORT[current])
  const { list: _list, ...filters } = apiFilter(search)
  // The list and a bulk action on its whole filter result share this, so the action never reaches another list's students
  const filterQuery = { ...filters, magang: [current] }
  const query = { ...filterQuery, sort: list.sort, dir: list.dir, page: list.page, pageSize: PAGE_SIZE }
  const [open, setOpen] = useState<{ action: RowAction; student?: Student } | null>(null)
  const outcome = useMagangOutcome((ids) => selection.pick(ids))
  const qc = useQueryClient()

  const { data, isLoading, isError, isPlaceholderData } = useQuery({
    queryKey: ['students', query],
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query } })),
    placeholderData: keepPreviousData,
  })
  const items = data?.items ?? []
  const total = data?.total ?? 0
  const selection = useRowSelection(JSON.stringify(filterQuery), items, (s) => s.id, total)
  const filtering = list.text !== '' || MAGANG_FACETS.some((f) => search[f.key]?.length)
  // Unggah laporan akhir is one student at a time, so Menunggu laporan has no ticks
  const bulkActions = ROW_ACTIONS[current].filter((a) => a.action !== 'upload')

  const dialog = () => {
    if (!open) return null
    const s = open.student
    if (open.action === 'upload')
      return (
        s && (
          <UploadLaporanDialog
            student={s}
            onClose={() => setOpen(null)}
            onUploaded={() => {
              selection.drop(s.id)
              qc.invalidateQueries({ queryKey: ['students'] })
            }}
          />
        )
      )
    const action = open.action
    const target: MagangTarget = s ? { ids: [s.id] } : selection.all ? { filter: filterQuery } : { ids: [...selection.ids] }
    const Dialog = DIALOGS[action]
    return (
      <Dialog
        target={target}
        count={s ? 1 : selection.count}
        name={s?.name}
        current={s && { ojtPartner: s.ojtPartner, supervisor: s.supervisor, placeSince: s.magang.placeSince }}
        onDone={(r) => {
          outcome.report(action, r)
          // The ticks stay when nobody changed, so staff can retry; a row acted on alone leaves them
          if (r.changed > 0) {
            if (s) selection.drop(s.id)
            else selection.clear()
          }
          setOpen(null)
        }}
        onClose={() => setOpen(null)}
      />
    )
  }

  return (
    // From md up the page fills the window (5rem = the shell's top bar and padding) and only the table scrolls.
    <div className="flex flex-col gap-4 md:h-[calc(100svh-5rem)]">
      <div>
        <h1 className="text-xl font-semibold">Magang</h1>
        <p className="text-sm text-muted-foreground">Penempatan magang mahasiswa: mulai, pindah, kembali.</p>
      </div>
      <Tabs value={current} onValueChange={(v) => list.set({ list: v === 'sedang' ? undefined : (v as MagangList), sort: undefined, dir: undefined })}>
        <TabsList>
          {MAGANG_LISTS.map((l) => {
            // The magang counts ignore the list filter, so every tab gets its count from whichever list is shown
            const n = data?.facets.magang.find((f) => f.value === l.key)?.count
            return (
              <TabsTrigger key={l.key} value={l.key}>
                {l.label}
                {n !== undefined && <span className="tabular-nums opacity-70">{n}</span>}
              </TabsTrigger>
            )
          })}
        </TabsList>
      </Tabs>
      <Input className="max-w-xs" aria-label="Cari nama atau NIM" placeholder="Cari nama atau NIM" value={list.text} onChange={(e) => list.setText(e.target.value)} />
      <FilterBar facets={MAGANG_FACETS} counts={data?.facets} selected={search} onToggle={list.toggle} onClear={() => list.clearFilters(MAGANG_FACETS.map((f) => f.key))} />
      {/* While another list or filter loads, the rows shown are the old one's: no ticking or row action on them */}
      <div className="relative flex min-h-0 flex-col md:flex-1" inert={isPlaceholderData}>
        {isError && !data ? (
          <p className="text-sm text-destructive">Gagal memuat mahasiswa.</p>
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-md border py-10 text-sm text-muted-foreground">
            <p>{filtering ? 'Tidak ada mahasiswa yang cocok' : `Tidak ada mahasiswa di daftar ${MAGANG_LISTS.find((l) => l.key === current)!.label}`}</p>
            {filtering && (
              // Not list.clearAll: it would also drop the list and land on Sedang magang
              <Button
                variant="outline"
                onClick={() => {
                  list.setText('')
                  list.clearFilters(MAGANG_FACETS.map((f) => f.key))
                }}
              >
                Hapus semua filter dan pencarian
              </Button>
            )}
          </div>
        ) : (
          <DataTable
            rows={items}
            rowKey={(s) => s.id}
            columns={magangColumns(current, (action, student) => setOpen({ action, student }))}
            sort={list.sort}
            dir={list.dir}
            onSort={list.sortBy}
            onOpen={(s) => navigate({ to: '/manajemen/mahasiswa/$id', params: { id: s.id }, search: {} })}
            openId={open?.student?.id}
            selection={bulkActions.length ? { ids: selection.ids, locked: selection.all, label: (s) => s.name, onToggle: selection.toggle, onTogglePage: selection.togglePage } : undefined}
          />
        )}
        <SelectionBar selection={selection} total={total}>
          {bulkActions.map((a) => (
            // Every row of the list is in the action's state, so each ticked row is one the action changes
            <Button key={a.action} size="sm" onClick={() => setOpen({ action: a.action })}>
              {a.label} ({selection.count})
            </Button>
          ))}
        </SelectionBar>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}
      {dialog()}
      {outcome.dialog}
    </div>
  )
}
