import { Link } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { Fragment, useState } from 'react'
import { BackArrow } from '@/components/back-arrow'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useJurusan } from '@/features/jurusan/use-jurusan'
import { useGenerateClasses } from '@/features/offerings/use-generate-classes'
import type { components } from '@/lib/api/schema'
import { type KelasState, kelasStepRow } from '@/lib/kelas-step'
import { editable, needsActiveTerm, offProposalWarning } from '@/lib/semester-setup'
import { useSetupData } from './use-setup-data'

type PlanRow = components['schemas']['ClassPlanRow']
const LEVEL_NAME = { d1: 'D1', d2: 'D2', d3: 'D3' } as const
const AUTO_JOIN = 'Mahasiswa otomatis ikut kelas kuliah programnya, tidak perlu dimasukkan satu per satu.'
const WARN = 'text-amber-700 dark:text-amber-400'

export function KelasStep({ id }: { id: string }) {
  const { term, terms, plan, offerings, anyActiveTerm, isLoading, error } = useSetupData(id)
  const jurusan = useJurusan()
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const [semesters, setSemesters] = useState<Record<string, string>>({})
  // The warning shown before Buat mata kuliah when a kelas's semester was changed from the proposal
  const [offProposal, setOffProposal] = useState<string | null>(null)

  const generate = useGenerateClasses(id)

  if (error) return <p className="text-sm text-destructive">{error.message}</p>
  if (isLoading || !plan || !offerings) return <p className="text-sm text-muted-foreground">Memuat…</p>
  if (!term) return <p className="text-sm text-muted-foreground">Semester tidak ditemukan.</p>

  const canEdit = editable(term, terms)
  // What each kelas shows and gets, at the semester staff picked for it, else the proposal
  const rows = plan.map((r) => ({ r, k: kelasStepRow(r, offerings, semesters[r.cohort.id], canEdit) }))
  const todo = rows.filter(({ k }) => k.runs)
  const q1 = needsActiveTerm({ term, plan, offerings, anyActiveTerm })
  const jurusanName = (r: PlanRow) => jurusan.data?.items.find((j) => j.id === r.jurusanId)?.name ?? 'jurusan'
  const make = () => generate.mutate(todo.map(({ r, k }) => ({ cohortId: r.cohort.id, semester: k.semester })), { onSettled: () => setOffProposal(null) })
  const build = () => {
    const warning = offProposalWarning(todo.map(({ r, k }) => ({ name: r.cohort.name, semester: k.semester, proposed: r.proposedSemester, reopened: k.reopened })))
    if (warning) setOffProposal(warning)
    else make()
  }
  // One row per kelas: its semester, programs, kelas kuliah made, and what (if anything) is in the way, with its fix
  const keadaan = (r: PlanRow, state: KelasState) => {
    switch (state.kind) {
      case 'none':
        return <span className="text-muted-foreground">{state.reason}</span>
      case 'cancelled':
        return <span className={WARN}>Semua kelas kuliahnya dibatalkan. Pilih semester lain untuk membuat yang baru, atau Pulihkan kelas kuliahnya.</span>
      case 'empty':
        return (
          <span className={`flex flex-wrap items-center gap-2 ${WARN}`}>
            Kurikulum {jurusanName(r)} {state.programs.map((l) => LEVEL_NAME[l]).join(', ')} semester {state.semester} kosong
            <Link to="/manajemen/kurikulum" search={{ jurusanId: r.jurusanId, level: state.programs[0] }} hash={`semester-${state.semester}`} className="underline underline-offset-4">Isi</Link>
          </span>
        )
      case 'ready':
        return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">Siap dibuat</span>
      case 'missing':
        return (
          <span className={`flex flex-wrap items-center gap-2 ${WARN}`}>
            {state.count} mata kuliah baru di kurikulum
            {/* For the semester its classes were made with, not a pick left on this screen */}
            {canEdit && !q1 && <Button variant="outline" size="sm" disabled={generate.isPending} onClick={() => generate.mutate([{ cohortId: r.cohort.id, semester: r.proposedSemester }])}>Tambahkan</Button>}
          </span>
        )
      case 'done':
        return <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Selesai</span>
    }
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
              {rows.map(({ r, k }) => {
                const own = offerings.filter((o) => o.cohort.id === r.cohort.id && !o.cancelled)
                return (
                  <Fragment key={r.cohort.id}>
                    <tr className="border-t align-top">
                      <td className="p-2">
                        <div className="font-medium">{r.cohort.name}</div>
                        <div className="text-xs text-muted-foreground">{r.activeStudents} mahasiswa{r.trainingStudents > 0 && `, ${r.trainingStudents} sedang magang`}</div>
                      </td>
                      <td className="p-2">
                        {k.semesters ? (
                          <Select value={String(k.semester)} onValueChange={(v) => setSemesters((x) => ({ ...x, [r.cohort.id]: v }))}>
                            <SelectTrigger className="h-8 w-20" aria-label={`Semester ${r.cohort.name}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {k.semesters.map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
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
                          {k.state && keadaan(r, k.state)}
                          {k.intakeNote && <span className={WARN}>{k.intakeNote}</span>}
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
          onConfirm={make}
          onClose={() => setOffProposal(null)}
        />
      )}
    </div>
  )
}
