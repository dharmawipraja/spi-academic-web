import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { BackArrow } from '@/components/back-arrow'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useJurusan } from '@/features/master/lookups'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { canGetClasses, editable, generateSummary, needsActiveTerm, offProposalWarning } from '@/lib/semester-setup'
import { useSetupData } from './use-setup-data'

type PlanRow = components['schemas']['ClassPlanRow']
const LEVEL_NAME = { d1: 'D1', d2: 'D2', d3: 'D3' } as const
const AUTO_JOIN = 'Mahasiswa otomatis ikut kelas kuliah di kelasnya, tidak perlu dimasukkan satu per satu.'
const WARN = 'text-amber-700 dark:text-amber-400'

function whyNot(r: PlanRow): string | null {
  if (r.activeStudents === 0) return 'Semua mahasiswanya sedang magang'
  if (r.proposedSemester > r.maxSemester) return 'Sudah melewati semester terakhir program'
  return null
}

export function KelasStep({ id }: { id: string }) {
  const qc = useQueryClient()
  const { term, plan, offerings, anyActiveTerm, isLoading, error } = useSetupData(id)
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

  const canEdit = editable(term)
  const semesterOf = (r: PlanRow) => Number(semesters[r.cohort.id] ?? r.proposedSemester)
  const todo = plan.filter((r) => canGetClasses(r) && !r.generated)
  const q1 = needsActiveTerm({ term, plan, offerings, anyActiveTerm })
  const jurusanName = (r: PlanRow) => jurusan.data?.items.find((j) => j.id === r.jurusanId)?.name ?? 'jurusan'
  // Step 3 lists made kelas, plus kelas whose kurikulum is still empty (that is what staff must fix)
  // (a kelas mixes programs, so it is the kurikulum of any of its programs)
  const withClasses = plan.filter((r) => r.generated || (r.activeStudents > 0 && r.emptyPrograms.length > 0))
  const isProblem = (r: PlanRow) => r.emptyPrograms.length > 0 || r.missingCourses > 0
  const problem = withClasses.filter(isProblem)
  const ready = withClasses.filter((r) => !isProblem(r))
  const run = (r: PlanRow) => generate.mutate([{ cohortId: r.cohort.id, semester: semesterOf(r) }])

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <Link to="/manajemen/semester/$id" params={{ id }} className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline">
          <BackArrow />
          Siapkan Semester {term.name}
        </Link>
        <h1 className="text-xl font-semibold">Buat kelas kuliah</h1>
        <p className="text-sm text-muted-foreground">{AUTO_JOIN}</p>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Kelas yang ikut</h2>
        {plan.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Belum ada kelas dengan mahasiswa In house. Masukkan mahasiswa ke kelasnya di halaman{' '}
            <Link to="/manajemen/mahasiswa" className="underline underline-offset-4">Mahasiswa</Link>.
          </p>
        )}
        <ul className="divide-y rounded-lg border">
          {plan.map((r) => {
            const reason = whyNot(r)
            const grey = !!reason && !r.generated
            return (
              <li key={r.cohort.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 p-3 text-sm ${grey ? 'text-muted-foreground' : ''}`}>
                <div className="min-w-40 flex-1">
                  <div className="font-medium">{r.cohort.name}</div>
                  <div className="text-muted-foreground">
                    {r.activeStudents} mahasiswa{r.trainingStudents > 0 && `, ${r.trainingStudents} sedang magang`}
                  </div>
                  {grey && <div>{reason}</div>}
                  {r.cutiPrograms.length > 0 && (
                    <div className={WARN}>
                      Mahasiswa {r.cutiPrograms.map((l) => LEVEL_NAME[l]).join(', ')} di kelas ini semuanya Cuti, jadi kelas kuliah programnya tidak dibuat. Bila ada yang kembali In house, tambahkan kelas kuliahnya di bagian Kelas kuliah tiap kelas.
                    </div>
                  )}
                  {r.generated && <div className="text-muted-foreground">Kelas kuliahnya sudah dibuat.</div>}
                </div>
                {!grey && (
                  <div className="flex items-center gap-2">
                    {canEdit && !r.generated && canGetClasses(r) ? (
                      <>
                      <span>semester ke-</span>
                      <Select value={String(semesterOf(r))} onValueChange={(v) => setSemesters((s) => ({ ...s, [r.cohort.id]: v }))}>
                        <SelectTrigger className="w-20" aria-label={`Semester ${r.cohort.name}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: r.maxSemester }, (_, i) => i + 1).map((n) => (
                            <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      </>
                    ) : (
                      <span className="font-medium">semester ke-{r.proposedSemester}</span>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        {canEdit && todo.length > 0 && (
          q1 ? (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
              <p className="flex-1">Belum ada semester yang berjalan. Mulai semester ini dulu (langkah 6), lalu kembali ke sini untuk membuat kelas kuliahnya.</p>
              <Button asChild variant="outline">
                <Link to="/manajemen/semester/$id" params={{ id }}>Ke langkah 6</Link>
              </Button>
            </div>
          ) : (
            <div>
              <Button
                disabled={generate.isPending}
                onClick={() => {
                  const warning = offProposalWarning(todo.map((r) => ({ name: r.cohort.name, semester: semesterOf(r), proposed: r.proposedSemester })))
                  if (warning) setOffProposal(warning)
                  else generate.mutate(todo.map((r) => ({ cohortId: r.cohort.id, semester: semesterOf(r) })))
                }}
              >
                {generate.isPending ? 'Membuat...' : `Buat kelas kuliah untuk ${todo.length} kelas`}
              </Button>
            </div>
          )
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Kelas kuliah tiap kelas</h2>
        {withClasses.length === 0 && <p className="text-sm text-muted-foreground">Belum ada kelas kuliah yang dibuat.</p>}
        {ready.length > 0 && <p className="text-sm text-muted-foreground">{ready.length} kelas siap</p>}
        {[...problem, ...ready].map((r) => {
          const own = offerings.filter((o) => o.cohort.id === r.cohort.id && !o.cancelled)
          const n = r.proposedSemester
          const list = (
            <ul className="mt-1 text-muted-foreground">
              {own.map((o) => (
                <li key={o.id}>{o.course.code} {o.course.name} · {o.course.sks} SKS</li>
              ))}
            </ul>
          )
          const head = `${r.cohort.name} · semester ke-${n} · ${own.length} kelas kuliah`
          if (!isProblem(r))
            return (
              <div key={r.cohort.id} className="rounded-lg border p-3 text-sm">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 text-left font-medium"
                  aria-expanded={!!open[r.cohort.id]}
                  onClick={() => setOpen((o) => ({ ...o, [r.cohort.id]: !o[r.cohort.id] }))}
                >
                  {head}
                  <ChevronDown className={`size-4 shrink-0 transition-transform ${open[r.cohort.id] ? 'rotate-180' : ''}`} aria-hidden />
                </button>
                {open[r.cohort.id] && list}
              </div>
            )
          return (
            <div key={r.cohort.id} className="rounded-lg border p-3 text-sm">
              <div className="font-medium">{head}</div>
              {list}
              {r.emptyPrograms.length > 0 && (
                <div className={`mt-2 flex flex-wrap items-center gap-2 ${WARN}`}>
                  <span>{r.cohort.name} masuk semester ke-{n}, tapi kurikulum {jurusanName(r)} {r.emptyPrograms.map((l) => LEVEL_NAME[l]).join(', ')} semester {n} masih kosong.</span>
                  <Button asChild variant="outline" size="sm">
                    <Link to="/manajemen/kurikulum" search={{ jurusanId: r.jurusanId, level: r.emptyPrograms[0] }} hash={`semester-${n}`}>Isi kurikulumnya</Link>
                  </Button>
                </div>
              )}
              {r.packageCourses > 0 && r.missingCourses > 0 && (
                <div className={`mt-2 flex flex-wrap items-center gap-2 ${WARN}`}>
                  <span>{r.missingCourses} mata kuliah baru di kurikulum belum punya kelas kuliah</span>
                  {canEdit && !q1 && (
                    <Button variant="outline" size="sm" disabled={generate.isPending} onClick={() => run(r)}>Tambahkan yang baru</Button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </section>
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
