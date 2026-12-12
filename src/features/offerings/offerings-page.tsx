import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, getRouteApi } from '@tanstack/react-router'
import { DataTable } from '@/components/data-table'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCohorts } from '@/features/master/lookups'
import { useCanChange } from '@/hooks/use-can-change'
import { useExcelDownload } from '@/hooks/use-excel-download'
import { api, unwrap } from '@/lib/api/client'
import { useListSearch } from '@/lib/list-search'
import { todayWita } from '@/lib/format'
import { startWeek } from '@/lib/meetings'
import { formatSlot } from '@/lib/schedule'
import { NilaiProgress } from './nilai-progress'
import { MeetingsCalendar } from './meetings-calendar'
import { useTermOfferings } from './use-term-offerings'

const PAGE_SIZE = 20
const route = getRouteApi('/_auth/manajemen/jadwal/')

export function OfferingsPage() {
  const canChange = useCanChange()
  const cohorts = useCohorts()
  const terms = useQuery({
    queryKey: ['terms', 'all'],
    queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { pageSize: 100 } } })),
  })
  // Semester, kelas, sort and page live in the URL, so a refresh or Back keeps them; with no sort the list goes by kelas then mata kuliah
  const navigate = route.useNavigate()
  const search = route.useSearch()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), '')
  const { termId: pickedTerm, cohortId } = search
  // true in the URL (a bare 1 would be quoted there); the API takes 1
  const incomplete = search.incomplete ? ('1' as const) : undefined
  // Kalender is the default view; ?view=daftar opens the list
  const calendar = search.view !== 'daftar'
  const page = list.page

  // Default to the active term, else the newest (the API lists newest first).
  const termId = pickedTerm ?? (terms.data?.items.find((t) => t.isActive) ?? terms.data?.items[0])?.id
  const term = terms.data?.items.find((t) => t.id === termId)
  const anyActive = !!terms.data?.items.some((t) => t.isActive)
  // Why Buat mata kuliah can't run, said next to it rather than after the dialog
  const blocked = !terms.data ? null
    : !terms.data.items.length ? 'none'
    : term?.closed ? 'closed'
    : !anyActive ? 'no_active'
    : null

  const query = useQuery({
    queryKey: ['class-offerings', termId, cohortId, incomplete, page, search.sort, search.dir],
    enabled: !!termId && !calendar,
    queryFn: async () => unwrap(await api.GET('/api/class-offerings', { params: { query: { termId: termId as string, cohortId, incomplete, page, pageSize: PAGE_SIZE, sort: search.sort, dir: search.dir } } })),
    placeholderData: keepPreviousData,
  })
  const { data } = query
  // With a kelas picked, the empty list speaks of that kelas, not the whole semester
  const kelasName = cohortId ? cohorts.data?.items.find((c) => c.id === cohortId)?.name : undefined
  const which = kelasName ? `kelas kuliah ${kelasName}` : 'kelas kuliah'
  const emptyText = incomplete ? `Nilai semua ${which} di semester ini sudah lengkap.` : `Belum ada ${which} di semester ini.`
  // Every class of the semester and kelas picked, in the list's order (Staf Akademik only)
  const download = useExcelDownload('kelas-kuliah.xlsx', () =>
    api.GET('/api/class-offerings/export', { params: { query: { termId: termId as string, cohortId, incomplete, sort: search.sort, dir: search.dir } }, parseAs: 'blob' }))
  // The calendar shows the whole term at once, so it needs every class, not one page
  // The calendar and its clash warnings need the whole term, whichever kelas is shown
  const all = useTermOfferings(termId, calendar)

  // A cancelled class has no place in the timetable
  const live = all.data?.filter((o) => !o.cancelled) ?? []
  const shown = cohortId ? live.filter((o) => o.cohort.id === cohortId) : live
  // The Kalender shows a real week of meetings (pertemuan); `week` in the URL keeps it across a refresh
  // WITA's today (ARCHITECTURE's Time rule), taken once so render stays pure
  const [today] = useState(() => todayWita())
  const from = startWeek(search.week, term, today)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Kelas kuliah &amp; jadwal</h1>
        {canChange && termId && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
              Unduh Excel
            </Button>
            <Button asChild>
              <Link to="/manajemen/semester/$id" params={{ id: termId }}>Siapkan semester ini</Link>
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Select
          value={termId ?? ''}
          // Another semester opens on its own current week, not the old one's
          onValueChange={(v) => list.set({ termId: v, week: undefined })}
        >
          <SelectTrigger className="w-56" aria-label="Filter semester">
            <SelectValue placeholder="Pilih semester" />
          </SelectTrigger>
          <SelectContent>
            {terms.data?.items.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
                {t.isActive ? ' (aktif)' : t.closed ? ' (sudah lewat)' : ''}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={cohortId ?? 'all'}
          onValueChange={(v) => list.set({ cohortId: v === 'all' ? undefined : v })}
        >
          <SelectTrigger className="w-48" aria-label="Filter kelas">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua kelas</SelectItem>
            {cohorts.data?.items.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {/* Only the classes Tutup semester would warn about, to remind their dosen (SAK-14) */}
        {!calendar && (
          <div className="flex items-center gap-2">
            <Switch id="nilai-belum-lengkap" checked={!!incomplete} onCheckedChange={(on) => list.set({ incomplete: on || undefined })} />
            <Label htmlFor="nilai-belum-lengkap">Hanya yang nilainya belum lengkap</Label>
          </div>
        )}
        <Tabs value={calendar ? 'kalender' : 'daftar'} onValueChange={(v) => list.set({ view: v === 'daftar' ? 'daftar' : undefined })} className="ml-auto">
          <TabsList aria-label="Tampilan kelas kuliah">
            <TabsTrigger value="kalender">Kalender</TabsTrigger>
            <TabsTrigger value="daftar">Daftar</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {blocked === 'none' && (
        <p className="rounded-md border bg-muted/50 p-3 text-sm">
          Belum ada semester.
          {canChange && (
            <>
              {' '}Tambahkan semesternya, lalu mulai semesternya di halaman{' '}
              <Link to="/manajemen/semester" className="underline underline-offset-4">
                Semester
              </Link>
              , lalu siapkan kelas kuliahnya lewat Siapkan semester.
            </>
          )}
        </p>
      )}
      {blocked === 'no_active' && (
        <p className="rounded-md border bg-muted/50 p-3 text-sm">
          Belum ada semester aktif.
          {canChange && termId && (
            <>
              {' '}Mulai semesternya di{' '}
              <Link to="/manajemen/semester/$id" params={{ id: termId }} className="underline underline-offset-4">
                Siapkan semester {term?.name}
              </Link>{' '}
              (langkah 4, Mulai semester) sebelum membuat kelas kuliah.
            </>
          )}
        </p>
      )}
      {blocked === 'closed' && <p className="rounded-md border bg-muted/50 p-3 text-sm">{term?.name} sudah lewat, jadi kelas kuliahnya hanya bisa dilihat.</p>}
      {calendar ? (
        terms.isError || all.isError ? (
          <p className="text-sm text-destructive">Gagal memuat jadwal kelas kuliah.</p>
        ) : !termId ? (
          !terms.data && <p className="text-sm text-muted-foreground">Memuat…</p>
        ) : !all.data ? (
          <p className="text-sm text-muted-foreground">Memuat jadwal…</p>
        ) : !shown.length ? (
          <p className="text-sm text-muted-foreground">Belum ada kelas kuliah di semester ini.</p>
        ) : (
          <MeetingsCalendar
            termId={termId}
            from={from}
            today={today}
            offerings={live}
            cohortId={cohortId}
            readOnly={!canChange || !!term?.closed}
            onWeek={(week) => navigate({ search: (s) => ({ ...s, week }), replace: true })}
            onPickKelas={(id) => list.set({ cohortId: id })}
          />
        )
      ) : terms.isError ? (
        <p className="text-sm text-destructive">Gagal memuat kelas kuliah.</p>
      ) : (
        <DataTable
          rows={data?.items ?? []}
          rowKey={(o) => o.id}
          sort={search.sort}
          dir={list.dir}
          onSort={list.sortBy}
          query={query}
          empty={termId ? emptyText : terms.data ? 'Belum ada semester.' : 'Memuat…'}
          onOpen={(o) => navigate({ to: '/manajemen/jadwal/$id', params: { id: o.id } })}
          columns={[
            {
              key: 'course',
              label: 'Mata Kuliah',
              cell: (o) => (
                // The row click is for the mouse; this link is the keyboard's way in, and opens in a new tab on a middle click
                <>
                  <Link to="/manajemen/jadwal/$id" params={{ id: o.id }} className={`font-medium underline-offset-4 hover:underline ${o.cancelled ? 'text-muted-foreground line-through' : ''}`} onClick={(e) => e.stopPropagation()}>
                    {o.course.code} {o.course.name}
                  </Link>
                  {o.cancelled && <span className="ml-2 rounded-full border px-1.5 py-0.5 text-xs text-muted-foreground">Dibatalkan</span>}
                </>
              ),
            },
            // Sorted, the least complete come first: the dosen to remind before Tutup semester (SAK-14)
            { key: 'nilai', label: 'Nilai', cell: (o) => <NilaiProgress complete={o.nilaiComplete} total={o.nilaiTotal} /> },
            {
              key: 'kelas',
              label: 'Kelas',
              cell: (o) => (
                <>
                  {o.cohort.name}
                  <span className="text-muted-foreground"> (semester ke-{o.semester})</span>
                </>
              ),
            },
            { label: 'Dosen', cell: (o) => (o.lecturers.length ? o.lecturers.map((l) => l.name).join(', ') : 'Belum ada') },
            { label: 'Jadwal', cell: (o) => (o.slots.length ? o.slots.map((s) => <div key={`${s.day}${s.startsAt}`}>{formatSlot(s)}</div>) : 'Belum ada') },
            { key: 'studentCount', label: 'Mahasiswa', cell: (o) => (o.leftCount > 0 ? `${o.studentCount} · ${o.leftCount} berhenti ikut` : o.studentCount) },
          ]}
        />
      )}
      {!calendar && data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}
    </div>
  )
}
