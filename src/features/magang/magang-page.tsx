import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-button'
import { Pager } from '@/components/pager'
import { SelectionBar } from '@/components/row-selection'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useExcelDownload } from '@/hooks/use-excel-download'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ImportDialog } from '@/components/import-dialog'
import { UploadLaporanDialog } from '@/features/graduation/upload-laporan-dialog'
import { NilaiDialog } from './nilai-dialog'
import { TugasAkhirDialog, UndoTugasAkhirDialog } from './tugas-akhir-dialog'
import type { Student } from '@/features/students/student-table'
import { useCanChange } from '@/hooks/use-can-change'
import { useRowSelection } from '@/hooks/use-row-selection'
import { api, unwrap } from '@/lib/api/client'
import { bulkMagangActions, dialogStart, type MagangAct } from '@/lib/entry-actions'
import { apiFilter } from '@/lib/list-search'
import { useListSearch } from '@/hooks/use-list-search'
import { MAGANG_LISTS, type MagangList, type MagangTarget, NILAI_LISTS, searchForList } from '@/lib/magang'
import { MAGANG_FACETS, type STUDENT_SORTS } from '@/lib/student-filter'
import { refreshStudentViews } from '@/lib/student-views'
import { magangColumns } from './magang-columns'
import { useMagangOutcome } from './magang-dialog'
import { MAGANG_DIALOGS } from './magang-dialogs'

const PAGE_SIZE = 50
const route = getRouteApi('/_auth/manajemen/magang')

// Belum: the oldest angkatan first, most likely due. Sedang: the earliest Mulai first, so the longest Lama. Menunggu: the
// earliest Kembali first, so the longest wait. An unknown Mulai or Kembali sorts first: staff look into it.
const LIST_NOTES: Partial<Record<MagangList, string>> = {
  menunggu_laporan: 'Sudah kembali dari tempat magang. Penguji ujian laporan magangnya bisa dipilih sekarang lewat Isi nilai di ⋯ barisnya; nilainya diisi setelah laporan akhirnya masuk. Unggah laporannya di sana juga; ia pindah ke Laporan diterima.',
  tugas_akhir: 'D3 yang laporan magangnya sudah diterima dan nilai ujian laporan magangnya dari ketiga dosen lulus. Unggah tugas akhirnya lewat ⋯ di barisnya; ia kembali ke Laporan diterima.',
  menunggu_lunas: 'Laporan akhirnya sudah diterima. D3 pindah ke Tugas akhir setelah nilai ujian laporan magangnya lulus, dan kembali ke sini setelah tugas akhirnya diterima. Ia Lulus lewat Luluskan, setelah nilai ujian laporan magangnya (rata-rata pembimbing, penguji 1 dan penguji 2) lengkap dan lebih dari 0, untuk D3 juga nilai tugas akhirnya, setiap semester kurikulumnya sudah diikuti, setiap mata kuliah yang pernah diambilnya punya nilai lebih dari 0, dan biaya kuliahnya lunas. Pembayaran dicatat di kasir dan terbaca di sini paling lambat 15 menit.',
}

const DEFAULT_SORT: Record<MagangList, (typeof STUDENT_SORTS)[number]> = { belum: 'angkatan', sedang: 'magangStartedOn', menunggu_laporan: 'magangEndedOn', tugas_akhir: 'magangEndedOn', menunggu_lunas: 'magangEndedOn' }

// Staf Akademik's magang lists: tick rows, or open a row's menu, to start, finish or move a magang, change the
// pembimbing, or upload the laporan akhir
export function MagangPage() {
  const canChange = useCanChange()
  // The router keeps the URL's own keys next to the validated ones, so a typed ?supervisor= must be dropped here too
  const raw = route.useSearch()
  const search = searchForList(raw, raw.list ?? 'sedang')
  const navigate = route.useNavigate()
  const current: MagangList = search.list ?? 'sedang'
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), DEFAULT_SORT[current])
  const { list: _list, lama6, angkatan, ...filters } = apiFilter(search)
  // The list and a bulk action on its whole filter result share these, so the action never reaches another list's students.
  // The URL's lama6 and angkatan are typed for the API's query; a bulk action's filter takes a boolean and numbers.
  const filterQuery = { ...filters, angkatan, ...(lama6 && { lama6: 'true' as const }), magang: [current] }
  const bulkFilter = { ...filters, ...(angkatan && { angkatan: angkatan.map(Number) }), ...(lama6 && { lama6: true }), magang: [current] }
  const query = { ...filterQuery, sort: list.sort, dir: list.dir, page: list.page, pageSize: PAGE_SIZE }
  const [open, setOpen] = useState<{ action: MagangAct; student?: Student } | null>(null)
  const [importing, setImporting] = useState(false)
  const qc = useQueryClient()

  const { data, isLoading, isError, isPlaceholderData } = useQuery({
    queryKey: ['students', query],
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query } })),
    placeholderData: keepPreviousData,
  })
  // The tab and filter counts follow the list and filters only, so a page turn or a sort doesn't ask again
  const counts = useQuery({
    queryKey: ['students', 'facets', filterQuery],
    queryFn: async () => unwrap(await api.GET('/api/students/facets', { params: { query: filterQuery } })),
    placeholderData: keepPreviousData,
  })
  const items = data?.items ?? []
  // Ticked rows can sit on other pages: remember every name seen, for the bulk confirm
  const seen = useRef(new Map<string, string>())
  // oxlint-disable-next-line react/refs -- a cache of fetched rows, written the same way by any render (a discarded one included)
  for (const s of items) seen.current.set(s.id, s.name)
  const total = data?.total ?? 0
  const selection = useRowSelection(JSON.stringify(filterQuery), items, (s) => s.id, total)
  const outcome = useMagangOutcome((ids) => selection.pick(ids))
  // Not list.clearAll: it would also drop the list. lama6 is no facet, so it goes by name.
  const clearFilters = () => list.set({ ...Object.fromEntries(MAGANG_FACETS.map((f) => [f.key, undefined])), lama6: undefined })
  const facets = MAGANG_FACETS.filter((f) => !(current !== 'sedang' && f.key === 'supervisor') && !(!NILAI_LISTS.includes(current) && f.key === 'nilai'))
  const filtering = list.text !== '' || !!search.lama6 || facets.some((f) => search[f.key]?.length)
  // Menunggu laporan has none (Unggah laporan akhir is one student at a time), so no ticks
  const bulkActions = bulkMagangActions(current)
  const download = useExcelDownload(`magang-${current}.xlsx`, () => api.GET('/api/students/export', { params: { query: { ...filterQuery, search: list.flush(), sort: list.sort, dir: list.dir } }, parseAs: 'blob' }))

  const dialog = () => {
    if (!open) return null
    const s = open.student
    // A student acted on alone may move to another list, so their tick goes
    const onSaved = () => s && selection.drop(s.id)
    if (open.action === 'upload')
      return (
        s && (
          <UploadLaporanDialog
            student={s}
            onClose={() => setOpen(null)}
            onUploaded={() => {
              selection.drop(s.id)
              refreshStudentViews(qc)
            }}
          />
        )
      )
    if (open.action === 'nilai') return s && <NilaiDialog student={s} onSaved={onSaved} onClose={() => setOpen(null)} />
    if (open.action === 'upload_tugas_akhir') return s && <TugasAkhirDialog student={s} onSaved={onSaved} onClose={() => setOpen(null)} />
    if (open.action === 'undo_tugas_akhir') return s && <UndoTugasAkhirDialog student={s} onSaved={onSaved} onClose={() => setOpen(null)} />
    const action = open.action
    const target: MagangTarget = s ? { ids: [s.id] } : selection.all ? { filter: bulkFilter } : { ids: [...selection.ids] }
    const names = selection.all ? items.map((i) => i.name) : [...selection.ids].flatMap((id) => seen.current.get(id) ?? [])
    const Dialog = MAGANG_DIALOGS[action]
    return (
      <Dialog
        target={target}
        count={s ? 1 : selection.count}
        name={s?.name}
        names={names}
        {...(s ? dialogStart(s) : {})}
        onDone={(r) => {
          // From the ticks, they become exactly the skipped ones; a row acted on alone leaves them, less itself once changed
          outcome.report(action, r, s ? { name: s.name } : { fromTicks: true })
          if (s && r.changed > 0) selection.drop(s.id)
          setOpen(null)
        }}
        onClose={() => setOpen(null)}
      />
    )
  }

  return (
    // From md up the page fills the window (5rem = the shell's top bar and padding) and only the table scrolls.
    <div className="flex flex-col gap-4 md:h-[calc(100svh-5rem)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Magang</h1>
          <p className="text-sm text-muted-foreground">Penempatan magang: mulai, pindah, kembali, laporan.</p>
        </div>
        {/* Pimpinan reads the lists: no import, download, row menu or ticking (the API refuses them too) */}
        {canChange && <div className="flex flex-wrap gap-2">
          {/* Nilai for many students at once, from Excel (Isi nilai in a row's menu is one at a time) */}
          <Button variant="outline" onClick={() => setImporting(true)}>
            Impor nilai
          </Button>
          <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
            Unduh Excel
          </Button>
        </div>}
      </div>
      {importing && (
        <ImportDialog
          title="Impor nilai"
          templatePath="/api/magang/nilai/import-template"
          importPath="/api/magang/nilai/import"
          templateFilename="template-nilai-ujian.xlsx"
          successNoun="nilai mahasiswa"
          onImported={() => refreshStudentViews(qc)}
          onClose={() => setImporting(false)}
        />
      )}
      <Tabs
        value={current}
        onValueChange={(v) => {
          const next = v as MagangList
          // The filters that don't apply to the new list go
          const kept = searchForList({ supervisor: search.supervisor, lama6: search.lama6, nilai: search.nilai }, next)
          list.set({ list: next === 'sedang' ? undefined : next, sort: undefined, dir: undefined, supervisor: kept.supervisor, lama6: kept.lama6, nilai: kept.nilai })
        }}
      >
        {/* Wraps onto more rows on a narrow screen instead of widening the page, as the Kurikulum board's jurusan do, so
            every count stays in view */}
        <TabsList className="flex-wrap group-data-horizontal/tabs:h-auto">
          {MAGANG_LISTS.map((l) => {
            // The magang counts ignore the list filter, so every tab gets its count from whichever list is shown
            const n = counts.data && (counts.data.facets.magang.find((f) => f.value === l.key)?.count ?? 0)
            return (
              <TabsTrigger key={l.key} value={l.key} className="h-auto">
                {l.label}
                {n !== undefined && <span className="tabular-nums opacity-70">{n}</span>}
              </TabsTrigger>
            )
          })}
        </TabsList>
      </Tabs>
      {/* What each list waits for, and what staff do next, said where the list is */}
      {LIST_NOTES[current] && <p className="text-sm text-muted-foreground">{LIST_NOTES[current]}</p>}
      <Input className="max-w-xs" aria-label="Cari nama atau NIM" placeholder="Cari nama atau NIM" value={list.text} onChange={(e) => list.setText(e.target.value)} />
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex-1">
          <FilterBar facets={facets} counts={counts.data?.facets} selected={search} onToggle={list.toggle} onClear={clearFilters} />
        </div>
        {current === 'sedang' && (
          <Button variant={search.lama6 ? 'secondary' : 'outline'} size="sm" aria-pressed={!!search.lama6} className={search.lama6 ? 'border-primary text-primary' : undefined} onClick={() => list.set({ lama6: search.lama6 ? undefined : true })}>
            Lebih dari 6 bulan
          </Button>
        )}
      </div>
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
              <Button
                variant="outline"
                onClick={() => {
                  list.setText('')
                  clearFilters()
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
            columns={magangColumns(current, canChange ? (action, student) => setOpen({ action, student }) : undefined)}
            sort={list.sort}
            dir={list.dir}
            onSort={list.sortBy}
            onOpen={(s) => navigate({ to: '/manajemen/mahasiswa/$id', params: { id: s.id }, search: {} })}
            openId={open?.student?.id}
            selection={canChange && bulkActions.length ? { ids: selection.ids, locked: selection.all, label: (s) => s.name, onToggle: selection.toggle, onTogglePage: selection.togglePage } : undefined}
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
      {/* oxlint-disable-next-line react/refs -- the dialog names ticked students from the cache this same render filled above */}
      {dialog()}
      {outcome.dialog}
    </div>
  )
}
