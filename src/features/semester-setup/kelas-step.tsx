import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { Fragment, useState } from 'react'
import { toast } from 'sonner'
import { BackArrow } from '@/components/back-arrow'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useJurusan } from '@/features/jurusan/use-jurusan'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { allCancelled, atSemester, canGetClasses, canPickSemester, editable, generateSummary, intakeNote, kuliahSemesters, needsActiveTerm, needsClasses, noKuliahKinds, offProposalWarning } from '@/lib/semester-setup'
import { useSetupData } from './use-setup-data'

type PlanRow = components['schemas']['ClassPlanRow']
const LEVEL_NAME = { d1: 'D1', d2: 'D2', d3: 'D3' } as const
const AUTO_JOIN = 'Mahasiswa otomatis ikut kelas kuliah programnya, tidak perlu dimasukkan satu per satu.'
const WARN = 'text-amber-700 dark:text-amber-400'

function whyNot(r: PlanRow): string | null {
  if (r.activeStudents === 0) return 'Semua mahasiswanya sedang magang'
  if (r.proposedSemester > r.maxSemester) return 'Sudah melewati semester terakhir program'
  const kinds = noKuliahKinds(r)
  if (kinds) return `Semester ${kinds}, tanpa kelas kuliah`
  return null
}

export function KelasStep({ id }: { id: string }) {
  const qc = useQueryClient()
  const { term, terms, plan, offerings, anyActiveTerm, isLoading, error } = useSetupData(id)
  const jurusan = useJurusan()
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [semesters, setSemesters] = useState<Record<string, string>>({})
  // The warning shown before Buat mata kuliah when a kelas's semester was changed from the proposal
  const [offProposal, setOffProposal] = useState<string | null>(null)

  const generate = useMutation({
    mutationFn: async (cohorts: { cohortId: string; semester: number }[]) =>
      unwrap(await api.POST('/api/class-offerings/generate', { body: { termId: id, cohorts } })),
    onSuccess: ({ items }) => {
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
      qc.invalidateQueries({ queryKey: ['cohorts'] })
      const { summary, skips } = generateSummary(items)
      if (summary) toast.success(summary)
      if (skips.length) toast.error(skips.join('\n'), { className: 'whitespace-pre-line' })
    },
    onError: (e) => toast.error(e.message),
  })

  if (error) return <p className="text-sm text-destructive">{error.message}</p>
  if (isLoading || !plan || !offerings) return <p className="text-sm text-muted-foreground">Memuat…</p>
  if (!term) return <p className="text-sm text-muted-foreground">Semester tidak ditemukan.</p>

  const canEdit = editable(term, terms)
  const semesterOf = (r: PlanRow) => Number(semesters[r.cohort.id] ?? r.proposedSemester)
  // A kelas whose classes were all cancelled is made again only for another semester: the same one makes nothing
  const reopened = (r: PlanRow) => allCancelled(r, offerings)
  const fresh = (r: PlanRow) => !r.generated || reopened(r)
  // The row as the semester staff picked reads it (SAK-41); the picker itself still shows for a row the proposal allows
  const picked = (r: PlanRow) => (fresh(r) ? atSemester(r, semesterOf(r)) : r)
  const todo = plan.filter((r) => needsClasses(picked(r), offerings) && !(reopened(r) && semesterOf(r) === r.proposedSemester))
  const q1 = needsActiveTerm({ term, plan, offerings, anyActiveTerm })
  const jurusanName = (r: PlanRow) => jurusan.data?.items.find((j) => j.id === r.jurusanId)?.name ?? 'jurusan'
  // Tambahkan: the semester the classes were made with, not a pick left on this screen
  const run = (r: PlanRow) => generate.mutate([{ cohortId: r.cohort.id, semester: r.proposedSemester }])

  const build = () => {
    const warning = offProposalWarning(todo.map((r) => ({ name: r.cohort.name, semester: semesterOf(r), proposed: r.proposedSemester, reopened: reopened(r) })))
    if (warning) setOffProposal(warning)
    else generate.mutate(todo.map((r) => ({ cohortId: r.cohort.id, semester: semesterOf(r) })))
  }
  // One row per kelas: its semester, programs, kelas kuliah made, and what (if anything) is in the way, with its fix
  const state = (r: PlanRow) => {
    const p = picked(r)
    const n = p.proposedSemester
    const reason = whyNot(p)
    if (fresh(r) && reason) return <span className="text-muted-foreground">{reason}</span>
    if (canEdit && reopened(r) && canGetClasses(r) && semesterOf(r) === r.proposedSemester) {
      return <span className={WARN}>Semua kelas kuliahnya dibatalkan. Pilih semester lain untuk membuat yang baru, atau Pulihkan kelas kuliahnya.</span>
    }
    const empty = p.emptyPrograms.length > 0 && (
      <span className={`flex flex-wrap items-center gap-2 ${WARN}`}>
        Kurikulum {jurusanName(r)} {p.emptyPrograms.map((l) => LEVEL_NAME[l]).join(', ')} semester {n} kosong
        <Link to="/manajemen/kurikulum" search={{ jurusanId: r.jurusanId, level: p.emptyPrograms[0] }} hash={`semester-${n}`} className="underline underline-offset-4">Isi</Link>
      </span>
    )
    if (fresh(r)) return empty || (canGetClasses(p) ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">Siap dibuat</span> : null)
    if (empty) return empty
    if (r.packageCourses > 0 && r.missingCourses > 0) {
      return (
        <span className={`flex flex-wrap items-center gap-2 ${WARN}`}>
          {r.missingCourses} mata kuliah baru di kurikulum
          {canEdit && !q1 && <Button variant="outline" size="sm" disabled={generate.isPending} onClick={() => run(r)}>Tambahkan</Button>}
        </span>
      )
    }
    return <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Selesai</span>
  }

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <div>
        <Link to="/manajemen/semester/$id" params={{ id }} className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline">
          <BackArrow />
          Siapkan Semester {term.name}
        </Link>
        <h1 className="text-xl font-semibold">Buat kelas kuliah</h1>
        <p className="text-sm text-muted-foreground">Kelas kuliah dibuat dari kurikulum tiap program di kelas. {AUTO_JOIN}</p>
      </div>

      {plan.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Belum ada kelas dengan mahasiswa In house. Masukkan mahasiswa ke kelasnya di halaman{' '}
          <Link to="/manajemen/mahasiswa" className="underline underline-offset-4">Mahasiswa</Link>.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>
                <th className="p-2 font-medium">Kelas</th>
                <th className="p-2 font-medium">Semester</th>
                <th className="p-2 font-medium">Program</th>
                <th className="p-2 font-medium">Kelas kuliah</th>
                <th className="p-2 font-medium">Keadaan</th>
              </tr>
            </thead>
            <tbody>
              {plan.map((r) => {
                const own = offerings.filter((o) => o.cohort.id === r.cohort.id && !o.cancelled)
                return (
                  <Fragment key={r.cohort.id}>
                    <tr className="border-t align-top">
                      <td className="p-2">
                        <div className="font-medium">{r.cohort.name}</div>
                        <div className="text-xs text-muted-foreground">{r.activeStudents} mahasiswa{r.trainingStudents > 0 && `, ${r.trainingStudents} sedang magang`}</div>
                      </td>
                      <td className="p-2">
                        {canEdit && fresh(r) && canPickSemester(r) ? (
                          <Select value={String(semesterOf(r))} onValueChange={(v) => setSemesters((x) => ({ ...x, [r.cohort.id]: v }))}>
                            <SelectTrigger className="h-8 w-20" aria-label={`Semester ${r.cohort.name}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {kuliahSemesters(r, semesterOf(r)).map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        ) : (
                          <>ke-{r.proposedSemester}</>
                        )}
                      </td>
                      <td className="p-2">{r.programs.length ? r.programs.map((l) => LEVEL_NAME[l]).join(', ') : '—'}</td>
                      <td className="p-2">
                        {own.length ? (
                          <button type="button" className="inline-flex items-center gap-1 underline-offset-4 hover:underline" aria-expanded={!!open[r.cohort.id]} onClick={() => setOpen((o) => ({ ...o, [r.cohort.id]: !o[r.cohort.id] }))}>
                            {own.length} dibuat
                            <ChevronDown className={`size-4 transition-transform ${open[r.cohort.id] ? 'rotate-180' : ''}`} aria-hidden />
                          </button>
                        ) : '—'}
                      </td>
                      <td className="p-2">
                        <div className="flex flex-col gap-1">
                          {state(r)}
                          {fresh(r) && intakeNote(r, semesterOf(r)) && <span className={WARN}>{intakeNote(r, semesterOf(r))}</span>}
                        </div>
                        {r.cutiPrograms.length > 0 && (
                          <div className={`mt-1 text-xs ${WARN}`}>
                            Mahasiswa {r.cutiPrograms.map((l) => LEVEL_NAME[l]).join(', ')} di kelas ini semuanya Cuti, jadi kelas kuliah programnya tidak dibuat. Tambahkan setelah ada yang kembali In house.
                          </div>
                        )}
                      </td>
                    </tr>
                    {open[r.cohort.id] && own.length > 0 && (
                      <tr>
                        <td colSpan={5} className="px-2 pb-2">
                          <ul className="rounded-md bg-muted/40 p-2 text-muted-foreground">
                            {own.map((o) => <li key={o.id}>{o.course.code} {o.course.name} · {o.course.sks} SKS</li>)}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {canEdit && todo.length > 0 && q1 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
          <p className="flex-1">Belum ada semester yang berjalan. Mulai semester ini dulu (langkah 4), lalu kembali ke sini untuk membuat kelas kuliahnya.</p>
          <Button asChild variant="outline">
            <Link to="/manajemen/semester/$id" params={{ id }}>Ke langkah 4</Link>
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {canEdit && todo.length > 0 && !q1 ? (
          <Button disabled={generate.isPending} onClick={build}>
            {generate.isPending ? 'Membuat...' : `Buat kelas kuliah untuk ${todo.length} kelas`}
          </Button>
        ) : <span />}
        <Button asChild variant={todo.length > 0 ? 'outline' : 'default'}>
          <Link to="/manajemen/semester/$id/dosen" params={{ id }}>Lanjut: Pilih dosen</Link>
        </Button>
      </div>
      {offProposal && (
        <ConfirmDialog
          title="Buat kelas kuliah dengan semester yang berbeda dari usulan?"
          description={offProposal}
          confirmLabel="Ya, buat kelas kuliahnya"
          pending={generate.isPending}
          onConfirm={() => generate.mutate(todo.map((r) => ({ cohortId: r.cohort.id, semester: semesterOf(r) })), { onSettled: () => setOffProposal(null) })}
          onClose={() => setOffProposal(null)}
        />
      )}
    </div>
  )
}
