import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { BackArrow } from '@/components/back-arrow'
import { restoredMessage } from '@/features/offerings/restored-message'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { SortButton } from '@/components/data-table'
import { AddToKelasDialog } from './add-to-kelas-dialog'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { KelasTimetable } from '@/features/offerings/kelas-timetable'
import { KelasAbsensi } from './kelas-absensi'
import { slotEntries } from '@/features/offerings/use-term-offerings'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS, programsLabel } from '@/lib/labels'
import { formatSlot } from '@/lib/schedule'
import { sortAria, useRowSort } from '@/lib/sort-rows'
import { refreshStudentViews } from '@/lib/student-views'
import { allCancelled, atSemester, beforeIntakeNote, canGetClasses, canPickSemester, coursePrograms, editable, generateSummary, intakeNote, kuliahSemesters, lockedNote, needsActiveTerm, noClassesReason, offProposalWarning } from '@/lib/semester-setup'

type Offering = components['schemas']['ClassOffering']
const route = getRouteApi('/_auth/manajemen/kelas/$id')
const authRoute = getRouteApi('/_auth')
const AUTO_JOIN = 'Mahasiswa otomatis ikut kelas kuliah di kelasnya, tidak perlu dimasukkan satu per satu.'

export function KelasPage({ id }: { id: string }) {
  const qc = useQueryClient()
  const search = route.useSearch()
  const navigate = route.useNavigate()
  // Rekap absensi is read by whoever reads each class's rekap: Staf Akademik and Pimpinan, not Admin Sistem (SAK-13)
  const roles = authRoute.useRouteContext().me.roles
  const readsRekap = roles.includes('staf_akademik') || roles.includes('pimpinan')
  const tab = search.tab === 'rekap-absensi' && !readsRekap ? 'mata-kuliah' : (search.tab ?? 'mata-kuliah')
  const [adding, setAdding] = useState(false)
  // A kelas whose classes this term were all cancelled is made again for another semester (as on Buat kelas kuliah)
  const [pick, setPick] = useState<string | null>(null)
  const [askOff, setAskOff] = useState(false)

  // shortcut: finds the kelas in the first 100 of the list, add GET /cohorts/{id} if there are ever more kelas
  const cohorts = useQuery({
    queryKey: ['cohorts', 'kelas-page'],
    queryFn: async () => unwrap(await api.GET('/api/cohorts', { params: { query: { page: 1, pageSize: 100 } } })),
  })
  // shortcut: terms come from the first 100 of the list, newest first
  const terms = useQuery({
    queryKey: ['terms', 'all'],
    queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { pageSize: 100 } } })),
  })
  const termList = terms.data?.items
  const term = termList?.find((t) => t.id === search.termId) ?? termList?.find((t) => t.isActive) ?? termList?.[0]
  const termId = term?.id

  const plan = useQuery({
    queryKey: ['class-offerings', 'plan', termId],
    enabled: !!termId,
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/plan', { params: { query: { termId: termId as string } } })),
  })
  const offerings = useQuery({
    queryKey: ['class-offerings', termId, 'kelas', id],
    enabled: !!termId,
    queryFn: async () => {
      // shortcut: one page of 100 classes for one kelas; a kelas has a few dozen at most
      const r = unwrap(await api.GET('/api/class-offerings', { params: { query: { termId: termId as string, cohortId: id, page: 1, pageSize: 100 } } }))
      return r.items
    },
  })
  // The kurikulum of the kelas's jurusan, to say which programs each kelas kuliah is for when the kelas mixes programs
  const packages = useQuery({
    queryKey: ['curriculum-packages', 'jurusan', cohorts.data?.items.find((c) => c.id === id)?.jurusan.id],
    // Not for a kelas that's gone: the page says so, without a stray error toast
    enabled: !!cohorts.data?.items.some((c) => c.id === id),
    queryFn: async () => unwrap(await api.GET('/api/curriculum-packages', { params: { query: { jurusanId: cohorts.data!.items.find((c) => c.id === id)!.jurusan.id, pageSize: 100 } } })).items,
  })
  const students = useQuery({
    queryKey: ['students', 'kelas', id],
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query: { kelas: [id], pageSize: 100 } } })),
  })

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['class-offerings'] })
    qc.invalidateQueries({ queryKey: ['cohorts'] })
  }
  // Pulihkan only: Batalkan opens the class page, which says when a Lulus student's nilai keeps it (SAK-33)
  const restore = useMutation({
    mutationFn: async (offeringId: string) => unwrap(await api.POST('/api/class-offerings/{id}/restore', { params: { path: { id: offeringId } } })),
    onSuccess: (r) => {
      toast.success(restoredMessage(r))
      refresh()
    },
    onError: (e) => toast.error(e.message),
  })
  const generate = useMutation({
    mutationFn: async (semester: number) =>
      unwrap(await api.POST('/api/class-offerings/generate', { body: { termId: termId as string, cohorts: [{ cohortId: id, semester }] } })),
    onSuccess: ({ items }) => {
      refresh()
      const { summary, skips } = generateSummary(items)
      if (summary) toast.success(summary)
      if (skips.length) toast.error(skips.join('\n'), { className: 'whitespace-pre-line' })
    },
    onError: (e) => toast.error(e.message),
  })

  if (cohorts.isLoading || terms.isLoading) return <p className="text-muted-foreground">Memuat...</p>
  const cohort = cohorts.data?.items.find((c) => c.id === id)
  if (!cohort) {
    return (
      <div className="flex flex-col gap-2">
        {/* A failed load isn't a missing kelas (SAK-32) */}
        {cohorts.data ? <p>Kelas tidak ditemukan</p> : <p className="text-sm text-destructive">Gagal memuat kelas.</p>}
        <Link to="/manajemen/kelas" className="inline-flex items-center gap-1 underline">
          <BackArrow />
          Kembali ke Kelas
        </Link>
      </div>
    )
  }
  const canEdit = !!term && editable(term, termList)
  const planRow = plan.data?.items.find((r) => r.cohort.id === id)
  const items = offerings.data ?? []
  const live = items.filter((o) => !o.cancelled)
  const reopened = !!planRow && !!offerings.data && allCancelled(planRow, items)
  const picked = Number(pick ?? planRow?.proposedSemester)
  // The plan row as the picked semester reads it (SAK-41), so the button and the reason follow the pick
  const pickedRow = planRow && atSemester(planRow, picked)
  // The term's own semester: its classes say it, else the plan's proposal; "sekarang" only for the running term
  const semester = items[0]?.semester ?? planRow?.proposedSemester ?? cohort.currentSemester
  const q1 = !!term && needsActiveTerm({ term, plan: [], offerings: [], anyActiveTerm: !!termList?.some((t) => t.isActive) })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link to="/manajemen/kelas" className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline">
            <BackArrow />
            Kelas
          </Link>
          <h1 className="text-xl font-semibold">{cohort.name}</h1>
          <p className="text-sm text-muted-foreground">
            {cohort.jurusan.name} · {programsLabel(cohort.programs, cohort.graduateCount)} · masuk {cohort.intakeYear}{cohort.intakeWave === 'non_reguler' ? ' Non-reguler' : ''} · {term?.isActive ? 'sekarang ' : ''}semester ke-{semester}
            {term && ` (${term.name})`}
          </p>
        </div>
        {termList && term && (
          <Select value={term.id} onValueChange={(v) => navigate({ search: (p) => ({ ...p, termId: v }), replace: true })}>
            <SelectTrigger className="w-52" aria-label="Semester">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {termList.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {term && !canEdit && <p className="rounded-md border bg-muted/50 p-3 text-sm">{lockedNote(term, termList ?? [])}</p>}

      <Tabs value={tab} onValueChange={(v) => navigate({ search: (p) => ({ ...p, tab: v as typeof tab }), replace: true })}>
        {/* Wraps onto a second row on a narrow screen instead of widening the page, as the Kurikulum board's jurusan do */}
        <TabsList className="flex-wrap group-data-horizontal/tabs:h-auto">
          <TabsTrigger value="mata-kuliah" className="h-auto">Kelas kuliah ({live.length})</TabsTrigger>
          <TabsTrigger value="mahasiswa" className="h-auto">Mahasiswa{students.data ? ` (${students.data.total})` : ''}</TabsTrigger>
          {/* The usual week (weekly jadwal); the dated week, with one-off changes, is the Kalender on the Jadwal page */}
          <TabsTrigger value="jadwal" className="h-auto">Jadwal mingguan</TabsTrigger>
          {readsRekap && <TabsTrigger value="rekap-absensi" className="h-auto">Rekap absensi</TabsTrigger>}
        </TabsList>

        <TabsContent value="mata-kuliah" className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{AUTO_JOIN}</p>
          {canEdit && q1 && (planRow?.missingCourses || (planRow && !planRow.generated && cohort.inHouseCount > 0)) ? (
            <div className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm">
              <p className="flex-1">Belum ada semester yang berjalan. Mulai semester ini dulu, lalu buat kelas kuliahnya.</p>
              <Button asChild variant="outline" size="sm">
                <Link to="/manajemen/semester/$id" params={{ id: term.id }}>
                  Ke halaman Siapkan
                </Link>
              </Button>
            </div>
          ) : null}
          {canEdit && plan.data && !planRow && beforeIntakeNote(term, cohort) && <p className="text-sm text-muted-foreground">{beforeIntakeNote(term, cohort)}</p>}
          {canEdit && !q1 && planRow && (!planRow.generated || reopened) && cohort.inHouseCount > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {canPickSemester(planRow) && (
                <Select value={String(picked)} onValueChange={setPick}>
                  <SelectTrigger className="h-9 w-32" aria-label="Semester kelas kuliah">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {kuliahSemesters(planRow, picked).map((n) => <SelectItem key={n} value={String(n)}>Semester {n}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
              <Button
                disabled={!pickedRow || !canGetClasses(pickedRow) || generate.isPending || (reopened && picked === planRow.proposedSemester)}
                onClick={() => (reopened || picked !== planRow.proposedSemester ? setAskOff(true) : generate.mutate(planRow.proposedSemester))}
              >
                Buat kelas kuliah dari kurikulum
              </Button>
              {/* The same semester makes nothing: its cancelled classes stay */}
              {reopened && canGetClasses(planRow) && picked === planRow.proposedSemester && (
                <span className="text-sm text-amber-700 dark:text-amber-400">Semua kelas kuliahnya dibatalkan. Pilih semester lain untuk membuat yang baru, atau Pulihkan kelas kuliahnya.</span>
              )}
              {!planRow.generated && intakeNote(planRow, picked) && <span className="text-sm text-amber-700 dark:text-amber-400">{intakeNote(planRow, picked)}</span>}
            </div>
          )}
          {/* Why there is no Buat mata kuliah (or it can't run): the button alone would leave staff guessing */}
          {canEdit && !q1 && items.length === 0 && noClassesReason(cohort, pickedRow) && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/40 p-3 text-sm">
              <span className="flex-1">{noClassesReason(cohort, pickedRow)}</span>
              {cohort.inHouseCount > 0 && planRow && planRow.packageCourses === 0 && planRow.emptyPrograms[0] && (
                <Button asChild size="sm" variant="outline">
                  <Link to="/manajemen/kurikulum" search={{ jurusanId: planRow.jurusanId, level: planRow.emptyPrograms[0] }} hash={`semester-${planRow.proposedSemester}`}>
                    Isi kurikulumnya
                  </Link>
                </Button>
              )}
            </div>
          )}
          {canEdit && !q1 && planRow && planRow.generated && planRow.missingCourses > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/40 p-3 text-sm">
              <span>{planRow.missingCourses} mata kuliah kurikulum belum punya kelas kuliah di kelas ini.</span>
              <Button size="sm" disabled={generate.isPending} onClick={() => generate.mutate(planRow.proposedSemester)}>
                Tambahkan yang baru
              </Button>
            </div>
          )}
          {offerings.isLoading ? (
            <p className="text-sm text-muted-foreground">Memuat...</p>
          ) : !term ? (
            terms.isError ? <p className="text-sm text-destructive">Gagal memuat semester.</p> : <p className="text-sm text-muted-foreground">Belum ada semester.</p>
          ) : !offerings.data && offerings.isError ? (
            <p className="text-sm text-destructive">Gagal memuat kelas kuliah.</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada kelas kuliah di {term?.name}.</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {items.map((o) => (
                <li key={o.id} className={`flex flex-wrap items-start justify-between gap-2 p-3 text-sm ${o.cancelled ? 'opacity-60' : ''}`}>
                  <div className="flex flex-col gap-0.5">
                    <Link to="/manajemen/jadwal/$id" params={{ id: o.id }} className="font-medium underline-offset-4 hover:underline">
                      {o.course.code} {o.course.name}
                    </Link>
                    <span className="text-muted-foreground">
                      {cohort.programs.length > 1 && packages.data && (() => {
                        const p = coursePrograms(packages.data, o.course.id, o.semester)
                        return p.length ? `untuk ${p.map((l) => LEVEL_LABELS[l]).join(', ')} · ` : ''
                      })()}
                      {o.course.sks} SKS · {o.studentCount} mahasiswa{o.leftCount > 0 && ` · ${o.leftCount} berhenti ikut`}{o.cancelled && ' · dibatalkan'}
                    </span>
                    <span>{o.lecturers.length ? o.lecturers.map((l) => l.name).join(', ') : <span className="text-destructive">Belum ada dosen</span>}</span>
                    <span>{o.slots.length ? o.slots.map(formatSlot).join('; ') : <span className="text-destructive">Belum ada jadwal</span>}</span>
                  </div>
                  <OfferingMenu o={o} pending={restore.isPending} onRestore={() => restore.mutate(o.id)} />
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="mahasiswa" className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{AUTO_JOIN}</p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link to="/manajemen/mahasiswa" search={{ kelas: [id] }} className="text-sm underline-offset-4 hover:underline">
              Buka di halaman Mahasiswa
            </Link>
            <Button size="sm" onClick={() => setAdding(true)}>
              Tambah mahasiswa
            </Button>
          </div>
          {students.isLoading ? (
            <p className="text-sm text-muted-foreground">Memuat...</p>
          ) : !students.data && students.isError ? (
            <p className="text-sm text-destructive">Gagal memuat mahasiswa.</p>
          ) : !students.data?.items.length ? (
            <p className="text-sm text-muted-foreground">Belum ada mahasiswa.</p>
          ) : (
            <KelasStudents kelas={cohort} students={students.data.items} />
          )}
        </TabsContent>

        <TabsContent value="jadwal">
          {live.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada kelas kuliah untuk dijadwalkan.</p> : <KelasTimetable offerings={live} entries={slotEntries(live)} onPickKelas={() => {}} />}
        </TabsContent>

        {readsRekap && termId && (
          <TabsContent value="rekap-absensi">
            <KelasAbsensi cohortId={id} termId={termId} />
          </TabsContent>
        )}
      </Tabs>

      {adding && <AddToKelasDialog kelas={cohort} onClose={() => setAdding(false)} />}
      {askOff && planRow && (
        <ConfirmDialog
          title="Buat kelas kuliah dengan semester yang berbeda dari usulan?"
          description={offProposalWarning([{ name: cohort.name, semester: picked, proposed: planRow.proposedSemester, reopened }]) ?? ''}
          confirmLabel="Ya, buat kelas kuliahnya"
          pending={generate.isPending}
          onConfirm={() => generate.mutate(picked, { onSettled: () => { setAskOff(false); setPick(null) } })}
          onClose={() => setAskOff(false)}
        />
      )}
    </div>
  )
}

function OfferingMenu({ o, pending, onRestore }: { o: Offering; pending: boolean; onRestore: () => void }) {
  const link = (hash: string, label: string) => (
    <DropdownMenuItem asChild>
      <Link to="/manajemen/jadwal/$id" params={{ id: o.id }} hash={hash}>
        {label}
      </Link>
    </DropdownMenuItem>
  )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Ubah ${o.course.name}`}>
          Ubah <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {!o.cancelled && !o.termClosed && (
          <>
            {link('dosen', 'Ganti dosen')}
            {link('jadwal', 'Ubah jadwal')}
          </>
        )}
        {link('mahasiswa', 'Lihat mahasiswa')}
        {!o.cancelled && !o.termClosed && link('mahasiswa', 'Tambah mahasiswa dari kelas lain')}
        {!o.termClosed && (
          <>
            <DropdownMenuSeparator />
            {o.cancelled ? (
              <DropdownMenuItem disabled={pending} onSelect={onRestore}>
                Pulihkan
              </DropdownMenuItem>
            ) : (
              // On the class page, whose Batalkan says when it can't be done (a Lulus counted its nilai)
              <DropdownMenuItem asChild variant="destructive">
                <Link to="/manajemen/jadwal/$id" params={{ id: o.id }}>
                  Batalkan kelas kuliah ini…
                </Link>
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

type Member = components['schemas']['StudentSummary']
type MemberKey = 'name' | 'nim' | 'level' | 'status'
const MEMBER_COLUMNS: { key: MemberKey; label: string }[] = [{ key: 'name', label: 'Nama' }, { key: 'nim', label: 'NIM' }, { key: 'level', label: 'Program' }, { key: 'status', label: 'Status' }]

// The kelas's students (at most 100, all on one page), sorted here by a click on a header. Keluarkan takes one out of the
// kelas, as emptying Kelas on the student page does: they leave its mata kuliah and join no other kelas.
function KelasStudents({ kelas, students }: { kelas: components['schemas']['Cohort']; students: Member[] }) {
  const qc = useQueryClient()
  const sorted = useRowSort(students, { name: (s) => s.name, nim: (s) => s.nim, level: (s) => s.level, status: (s) => STUDENT_STATUS_LABELS[s.status] })
  const [removing, setRemoving] = useState<Member | null>(null)
  const remove = useMutation({
    mutationFn: async (s: Member) => unwrap(await api.PATCH('/api/students/{id}', { params: { path: { id: s.id } }, body: { cohortId: null } })),
    onSuccess: async (_, s) => {
      await Promise.all([refreshStudentViews(qc), qc.invalidateQueries({ queryKey: ['cohorts'] })])
      toast.success(`${s.name} keluar dari kelas ${kelas.name}`)
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => setRemoving(null),
  })
  return (
    <>
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            {MEMBER_COLUMNS.map((c) => (
              <th key={c.key} className="p-2" aria-sort={sortAria(sorted.sort === c.key, sorted.dir)}>
                <SortButton label={c.label} sorted={sorted.sort === c.key} dir={sorted.dir} onSort={() => sorted.sortBy(c.key)} />
              </th>
            ))}
            <th className="p-2">
              <span className="sr-only">Aksi</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.rows.map((s) => (
            <tr key={s.id} className="border-t">
              <td className="p-2">{s.name}</td>
              <td className="p-2 tabular-nums">{s.nim}</td>
              <td className="p-2">{LEVEL_LABELS[s.level]}</td>
              <td className="p-2">
                <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_TONES[s.status]}`}>{STUDENT_STATUS_LABELS[s.status]}</span>
              </td>
              <td className="p-2 text-right">
                <Button variant="outline" size="sm" aria-label={`Keluarkan ${s.name} (${s.nim}) dari kelas`} onClick={() => setRemoving(s)}>
                  Keluarkan
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {removing && (
        <ConfirmDialog
          title={`Keluarkan ${removing.name} dari kelas ${kelas.name}?`}
          description="Ia keluar dari kelas kuliah di kelas ini mulai semester yang berjalan dan tidak masuk kelas lain. Masukkan lagi lewat Tambah mahasiswa bila perlu."
          confirmLabel="Keluarkan"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  )
}
