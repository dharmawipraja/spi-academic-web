import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { DataTable } from '@/components/data-table'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCohorts } from '@/features/master/lookups'
import { api, unwrap } from '@/lib/api/client'
import { useListSearch } from '@/lib/list-search'
import { clashLine, findClashes, formatSlot } from '@/lib/schedule'
import { GenerateDialog } from './generate-dialog'
import { KelasTimetable } from './kelas-timetable'
import { toClashClass, useTermOfferings } from './use-term-offerings'
import { WeekCalendar } from './week-calendar'

const PAGE_SIZE = 20
const route = getRouteApi('/_auth/manajemen/kelas-kuliah/')

export function OfferingsPage() {
  const cohorts = useCohorts()
  const terms = useQuery({
    queryKey: ['terms', 'all'],
    queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { pageSize: 100 } } })),
  })
  // Semester, kelas and page live in the URL, so a refresh or Back keeps them; this list has no sort
  const navigate = route.useNavigate()
  const search = route.useSearch()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), '')
  const { termId: pickedTerm, cohortId } = search
  const calendar = search.view === 'kalender'
  const page = list.page
  const [generating, setGenerating] = useState(false)

  // Default to the active term, else the newest (the API lists newest first).
  const termId = pickedTerm ?? (terms.data?.items.find((t) => t.isActive) ?? terms.data?.items[0])?.id
  const term = terms.data?.items.find((t) => t.id === termId)
  const anyActive = !!terms.data?.items.some((t) => t.isActive)
  // Why Buat kelas kuliah can't run, said next to it rather than after the dialog
  const blocked = !terms.data ? null
    : !terms.data.items.length ? 'none'
    : term?.closed ? 'closed'
    : !anyActive ? 'no_active'
    : null

  const query = useQuery({
    queryKey: ['class-offerings', termId, cohortId, page],
    enabled: !!termId && !calendar,
    queryFn: async () => unwrap(await api.GET('/api/class-offerings', { params: { query: { termId: termId as string, cohortId, page, pageSize: PAGE_SIZE } } })),
    placeholderData: keepPreviousData,
  })
  const { data } = query
  // The calendar shows the whole term at once, so it needs every class, not one page
  // The calendar and its clash warnings need the whole term, whichever kelas is shown
  const all = useTermOfferings(termId, calendar)

  // A cancelled class has no place in the timetable
  const live = all.data?.filter((o) => !o.cancelled) ?? []
  const shown = cohortId ? live.filter((o) => o.cohort.id === cohortId) : live
  // Clashes are warned about, never blocked (the owner, 2026-11-20); with one kelas shown, those that touch its classes
  const clashes = findClashes(live.map(toClashClass)).filter((c) => !cohortId || shown.some((o) => o.id === c.a.id || o.id === c.b.id))
  const clashed = new Set(clashes.flatMap((c) => [`${c.a.id}|${c.day}|${c.a.startsAt}`, `${c.b.id}|${c.day}|${c.b.startsAt}`]))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Kelas Kuliah</h1>
        <Button disabled={!termId || blocked !== null} onClick={() => setGenerating(true)}>
          Buat kelas kuliah
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Select
          value={termId ?? ''}
          onValueChange={(v) => list.set({ termId: v })}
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
        <Tabs value={calendar ? 'kalender' : 'daftar'} onValueChange={(v) => list.set({ view: v === 'kalender' ? 'kalender' : undefined })} className="ml-auto">
          <TabsList aria-label="Tampilan kelas kuliah">
            <TabsTrigger value="daftar">Daftar</TabsTrigger>
            <TabsTrigger value="kalender">Kalender</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      {blocked === 'none' && (
        <p className="rounded-md border bg-muted/50 p-3 text-sm">
          Belum ada semester. Tambahkan dan aktifkan semesternya dulu di halaman{' '}
          <Link to="/manajemen/semester" className="underline underline-offset-4">
            Semester
          </Link>
          , lalu buat kelas kuliahnya di sini.
        </p>
      )}
      {blocked === 'no_active' && (
        <p className="rounded-md border bg-muted/50 p-3 text-sm">
          Belum ada semester aktif. Aktifkan semesternya di halaman{' '}
          <Link to="/manajemen/semester" className="underline underline-offset-4">
            Semester
          </Link>{' '}
          sebelum membuat kelas kuliah.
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
          <div className="flex flex-col gap-3">
            {clashes.length > 0 && (
              <details className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
                <summary className="cursor-pointer font-medium text-destructive">{clashes.length} jadwal bentrok</summary>
                <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
                  {clashes.map((c, i) => (
                    <li key={i}>{clashLine(c)}</li>
                  ))}
                </ul>
              </details>
            )}
            {cohortId ? (
              <WeekCalendar classes={shown} describe={(o) => ({ title: `${o.course.code} ${o.course.name}`, subtitle: o.lecturers.map((l) => l.name).join(', ') })} offeringIdOf={(o) => o.id} />
            ) : (
              <KelasTimetable offerings={shown} clashed={clashed} onPickKelas={(id) => list.set({ cohortId: id })} />
            )}
          </div>
        )
      ) : terms.isError ? (
        <p className="text-sm text-destructive">Gagal memuat kelas kuliah.</p>
      ) : (
        <DataTable
          rows={data?.items ?? []}
          rowKey={(o) => o.id}
          query={query}
          empty={termId ? 'Belum ada kelas kuliah di semester ini.' : terms.data ? 'Belum ada semester.' : 'Memuat…'}
          onOpen={(o) => navigate({ to: '/manajemen/kelas-kuliah/$id', params: { id: o.id } })}
          columns={[
            {
              label: 'Mata Kuliah',
              cell: (o) => (
                // The row click is for the mouse; this link is the keyboard's way in, and opens in a new tab on a middle click
                <>
                  <Link to="/manajemen/kelas-kuliah/$id" params={{ id: o.id }} className={`font-medium underline-offset-4 hover:underline ${o.cancelled ? 'text-muted-foreground line-through' : ''}`} onClick={(e) => e.stopPropagation()}>
                    {o.course.code} {o.course.name}
                  </Link>
                  {o.cancelled && <span className="ml-2 rounded-full border px-1.5 py-0.5 text-xs text-muted-foreground">Dibatalkan</span>}
                </>
              ),
            },
            {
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
            { label: 'Mahasiswa', cell: (o) => o.studentCount },
          ]}
        />
      )}
      {!calendar && data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}

      {generating && termId && <GenerateDialog termId={termId} onClose={() => setGenerating(false)} />}
    </div>
  )
}
