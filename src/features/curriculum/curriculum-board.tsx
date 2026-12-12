import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, getRouteApi, useLocation } from '@tanstack/react-router'
import { MoreVertical } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ImportDialog } from '@/components/import-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCanChange } from '@/hooks/use-can-change'
import { useExcelDownload } from '@/hooks/use-excel-download'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { type Level, LEVEL_LABELS, LEVEL_SEMESTERS, LEVELS, semesterNote } from '@/lib/labels'
import { useJurusan } from '../master/lookups'
import { AddCoursePopover } from './add-course-popover'
import { loadAllPackages } from './all-packages'

const route = getRouteApi('/_auth/manajemen/kurikulum')
type Pkg = components['schemas']['CurriculumPackage']
type PackageCourse = Pkg['courses'][number]


export function CurriculumBoard() {
  const qc = useQueryClient()
  const { data: jurusan } = useJurusan()
  const navigate = route.useNavigate()
  const { jurusanId, level = 'd1' } = route.useSearch()
  const setJurusanId = (v: string) => navigate({ search: (s) => ({ ...s, jurusanId: v }), replace: true })
  const setLevel = (v: Level) => navigate({ search: (s) => ({ ...s, level: v === 'd1' ? undefined : v }), replace: true })
  const [importing, setImporting] = useState(false)
  const selected = jurusanId ?? jurusan?.items[0]?.id
  // The jurusan and program on the board (Staf Akademik only)
  const canChange = useCanChange()
  const download = useExcelDownload('kurikulum.xlsx', () => api.GET('/api/curriculum-packages/export', { params: { query: { jurusanId: selected, level } }, parseAs: 'blob' }))
  const selectedJurusan = jurusan?.items.find((j) => j.id === selected)

  const { data: packages, error } = useQuery({
    queryKey: ['curriculum-packages', 'all'],
    // Every jurusan's: a card needs to know whether its course also sits in another jurusan
    queryFn: loadAllPackages,
    // The page shows the error itself, in place of the board
    meta: { errorToast: false },
  })

  // The router's own hash scroll misses the columns on a cold load: they only exist once the data has arrived
  const hash = useLocation({ select: (l) => l.hash })
  const scrolled = useRef('')
  const ready = !!packages && !!selected
  useEffect(() => {
    // Once per jurusan, level and hash, so a refetch after a save does not jump back
    const key = `${selected}-${level}#${hash}`
    if (!ready || !hash || scrolled.current === key) return
    scrolled.current = key
    document.getElementById(hash)?.scrollIntoView()
  }, [ready, hash, selected, level])

  const semesters = Array.from({ length: LEVEL_SEMESTERS[level] }, (_, i) => i + 1)
  const inBoard = (p: Pkg) => p.jurusan.id === selected && p.level === level
  const columnCourses = (s: number) => packages?.find((p) => inBoard(p) && p.semester === s)?.courses ?? []
  const elsewhere = (courseId: string) => packages?.filter((p) => p.jurusan.id !== selected && p.courses.some((c) => c.id === courseId)) ?? []

  const whereIs = (courseId: string) =>
    (packages ?? [])
      .filter((p) => p.courses.some((c) => c.id === courseId))
      .map((p) => (inBoard(p) ? `sekarang di Semester ${p.semester}` : `di ${p.jurusan.code} ${LEVEL_LABELS[p.level]} semester ${p.semester}`))
      .join(', ')

  // Saves run one after another and read the column from the cache only when their turn comes, so a quick second
  // edit never sends a list that misses the first one
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const [saving, setSaving] = useState(0)
  const current = (semester: number) =>
    qc.getQueryData<Pkg[]>(['curriculum-packages', 'all'])?.find((p) => inBoard(p) && p.semester === semester)?.courses ?? []
  // `before`: the column as this board has it, so a save over someone else's newer one is refused (KURIKULUM_BERUBAH,
  // SAK-40). The saved column goes into the cache at once, so a move's next step (or its undo) starts from it
  const put = async (semester: number, edit: (cur: PackageCourse[]) => PackageCourse[]) => {
    const cur = current(semester)
    const saved = unwrap(
      await api.PUT('/api/curriculum-packages/{jurusanId}/{level}/{semester}', {
        params: { path: { jurusanId: selected!, level, semester } },
        body: { courseIds: edit(cur).map((c) => c.id), before: cur.map((c) => c.id) },
      }),
    )
    qc.setQueryData<Pkg[]>(['curriculum-packages', 'all'], (all) => all && [...all.filter((p) => !(inBoard(p) && p.semester === semester)), saved])
    return saved
  }
  // Runs the saves in order; any failure is shown as it came and the board reloads to what the server has
  function save(steps: Array<() => Promise<unknown>>) {
    setSaving((n) => n + 1)
    const run = queue.current.then(async () => {
      try {
        for (const step of steps) await step()
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Terjadi kesalahan. Coba lagi.')
        throw e
      } finally {
        await qc.invalidateQueries({ queryKey: ['curriculum-packages'] })
        setSaving((n) => n - 1)
      }
    })
    queue.current = run.catch(() => {})
    return run
  }
  const add = (semester: number, course: PackageCourse) => save([() => put(semester, (cur) => [...cur, course])])
  const remove = (semester: number, course: PackageCourse) =>
    save([() => put(semester, (cur) => cur.filter((c) => c.id !== course.id))]).catch(() => {})
  // Target first (add), then source (remove), so a failure between the two never loses the course. A source that refuses
  // (its class still runs, KURIKULUM_DIPAKAI) takes the course back out of the target, so it isn't left in both (SAK-39);
  // put has already written the target as saved into the cache, so the undo starts from it
  const move = (from: number, to: number, course: PackageCourse) =>
    save([
      () => put(to, (cur) => [...cur, course]),
      () => put(from, (cur) => cur.filter((c) => c.id !== course.id)).catch(async (e: unknown) => {
        await put(to, (cur) => cur.filter((c) => c.id !== course.id)).catch(() => {})
        throw e
      }),
    ]).catch(() => {})

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">
            Kurikulum {selectedJurusan?.name} {LEVEL_LABELS[level]}
          </h1>
          <p className="text-sm text-muted-foreground">
            Mata kuliah yang dipelajari di tiap semester. Saat semester baru disiapkan, kelas kuliahnya otomatis dibuat untuk kelas yang memakai kurikulum ini.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canChange && (
            <Button variant="outline" disabled={download.isPending || !selected} onClick={() => download.mutate()}>
              Unduh Excel
            </Button>
          )}
          <Button variant="outline" onClick={() => setImporting(true)}>
            Impor kurikulum
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Tabs value={selected ?? ''} onValueChange={setJurusanId}>
          <TabsList className="h-auto flex-wrap">
            {jurusan?.items.map((j) => (
              <TabsTrigger key={j.id} value={j.id}>
                {j.name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Tabs value={level} onValueChange={(v) => setLevel(v as Level)}>
          <TabsList>
            {LEVELS.map((l) => (
              <TabsTrigger key={l} value={l}>
                {LEVEL_LABELS[l]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      {jurusan && jurusan.items.length === 0 && (
        <p className="rounded-md border bg-muted/50 p-3 text-sm">
          Belum ada jurusan. Tambahkan dulu di halaman{' '}
          <Link to="/manajemen/jurusan" className="underline underline-offset-4">
            Jurusan
          </Link>
          , lalu isi kurikulumnya di sini.
        </p>
      )}
      {selected && !packages && <p className="text-sm text-muted-foreground">{error ? error.message : 'Memuat...'}</p>}
      {selected && packages && (
        // The board scrolls sideways inside its own box, so narrow screens never widen the page
        <div className="flex items-start gap-3 overflow-x-auto pb-2">
          {semesters.map((s) => {
            const courses = columnCourses(s)
            const sks = courses.reduce((n, c) => n + c.sks, 0)
            const note = semesterNote(level, s)
            return (
              <section key={s} id={`semester-${s}`} className={`flex w-64 shrink-0 scroll-mt-4 flex-col gap-2 rounded-lg border bg-muted/30 p-3 ${note ? 'border-dashed' : ''}`}>
                <header>
                  <h2 className="text-sm font-semibold">Semester {s}</h2>
                  <p className="text-xs text-muted-foreground">
                    {note ?? (courses.length === 0 ? 'Belum ada mata kuliah' : `${courses.length} mata kuliah · ${sks} SKS`)}
                  </p>
                </header>
                {courses.map((c) => (
                  <div key={c.id} className="flex items-start justify-between gap-1 rounded-md border bg-background p-2 text-sm">
                    <div className="min-w-0">
                      <p>{c.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {c.code} · {c.sks} SKS{elsewhere(c.id).length > 0 && ' · juga di jurusan lain'}
                      </p>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-7 shrink-0" aria-label={`Menu ${c.name}`} disabled={saving > 0}>
                          <MoreVertical />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuSub>
                          <DropdownMenuSubTrigger>Pindah ke semester lain</DropdownMenuSubTrigger>
                          <DropdownMenuSubContent>
                            {semesters
                              .filter((t) => t !== s && !semesterNote(level, t) && !columnCourses(t).some((x) => x.id === c.id))
                              .map((t) => (
                                <DropdownMenuItem key={t} onSelect={() => move(s, t, c)}>
                                  Semester {t}
                                </DropdownMenuItem>
                              ))}
                          </DropdownMenuSubContent>
                        </DropdownMenuSub>
                        <DropdownMenuItem onSelect={() => remove(s, c)}>Hapus dari kurikulum</DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link to="/manajemen/mata-kuliah" search={{ q: c.code }}>
                            Lihat detail mata kuliah
                          </Link>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                ))}
                {!note && (
                  <AddCoursePopover
                    semester={s}
                    disabled={saving > 0}
                    whereIs={whereIs}
                    inColumn={(id) => courses.some((c) => c.id === id)}
                    onAdd={(course) => add(s, course)}
                  />
                )}
              </section>
            )
          })}
        </div>
      )}
      <p className="text-sm text-muted-foreground">Perubahan hanya berlaku untuk kelas kuliah yang dibuat setelah ini.</p>
      {importing && (
        <ImportDialog
          title="Impor Kurikulum"
          templatePath="/api/curriculum-packages/import-template"
          importPath="/api/curriculum-packages/import"
          templateFilename="template-kurikulum.xlsx"
          onImported={() => qc.invalidateQueries({ queryKey: ['curriculum-packages'] })}
          onClose={() => setImporting(false)}
        />
      )}
    </div>
  )
}
