import { Link, getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { BackArrow } from '@/components/back-arrow'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useGenerateClasses } from '@/features/offerings/use-generate-classes'
import { WeekCalendar } from '@/features/offerings/week-calendar'
import type { components } from '@/lib/api/schema'
import { kelasPlan } from '@/lib/kelas-plan'
import { programsLabel } from '@/lib/labels'
import { AddToKelasDialog } from './add-to-kelas-dialog'
import { KelasAbsensi } from './kelas-absensi'
import { KelasOfferingList } from './kelas-offerings'
import { KelasPlanPanel } from './kelas-plan-panel'
import { KelasStudentsTab } from './kelas-students'
import { useKelasData, useRestoreOffering } from './use-kelas-data'

type Term = components['schemas']['Term']
const route = getRouteApi('/_auth/manajemen/kelas/$id')
const authRoute = getRouteApi('/_auth')
const AUTO_JOIN = 'Mahasiswa otomatis ikut kelas kuliah di kelasnya, tidak perlu dimasukkan satu per satu.'

/**
 * One kelas in one term (?termId): its kelas kuliah with Buat kelas kuliah, its students, its weekly jadwal and, for Staf
 * Akademik, its rekap absensi, each a tab (?tab). What to offer is kelasPlan's; the tabs' contents are their own units.
 */
export function KelasPage({ id }: { id: string }) {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  // Rekap absensi is Staf Akademik's, as the API allows (SAK-105): Pimpinan has no Kelas page and reads each kelas kuliah's rekap
  const readsRekap = authRoute.useRouteContext().me.roles.includes('staf_akademik')
  const tab = search.tab === 'rekap-absensi' && !readsRekap ? 'mata-kuliah' : (search.tab ?? 'mata-kuliah')
  const [adding, setAdding] = useState(false)
  // Kept here, above the tabs (Radix unmounts the tab not shown), so a tab switch keeps them and a running Buat kelas
  // kuliah or Pulihkan stays pending. A kelas whose classes this term were all cancelled is made again for another
  // semester (as on Buat kelas kuliah)
  const [pick, setPick] = useState<string | null>(null)
  const [askOff, setAskOff] = useState(false)
  const { cohorts, kelas: cohort, terms, termList, term, plan: planQuery, planRow, offerings, packages, students } = useKelasData(id, search.termId)
  const generate = useGenerateClasses(term?.id)
  const restore = useRestoreOffering()

  if (cohorts.isLoading || terms.isLoading) return <p className="text-muted-foreground">Memuat...</p>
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
  const plan = kelasPlan({ cohort, term, terms: termList, row: planRow, planLoaded: !!planQuery.data, offerings: offerings.data, pick })
  const live = (offerings.data ?? []).filter((o) => !o.cancelled)

  return (
    <div className="flex flex-col gap-4">
      <KelasHeader
        cohort={cohort}
        term={term}
        terms={termList}
        semester={plan.semester}
        onTerm={(v) => navigate({ search: (p) => ({ ...p, termId: v }), replace: true })}
      />
      {plan.locked && <p className="rounded-md border bg-muted/50 p-3 text-sm">{plan.locked}</p>}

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
          {term && <KelasPlanPanel plan={plan} termId={term.id} pending={generate.isPending} onPick={setPick} onRun={(semester) => generate.mutate([{ cohortId: id, semester }])} onAsk={() => setAskOff(true)} />}
          <KelasOfferingList offerings={offerings} term={term} termsFailed={terms.isError} programs={cohort.programs} packages={packages.data} restorePending={restore.isPending} onRestore={(o) => restore.mutate(o)} />
        </TabsContent>

        <TabsContent value="mahasiswa" className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{AUTO_JOIN}</p>
          <KelasStudentsTab kelas={cohort} students={students} onAdd={() => setAdding(true)} />
        </TabsContent>

        <TabsContent value="jadwal">
          {live.length === 0
            ? <p className="text-sm text-muted-foreground">Belum ada kelas kuliah untuk dijadwalkan.</p>
            : <WeekCalendar classes={live} describe={(o) => ({ title: `${o.course.code} ${o.course.name}`, subtitle: o.lecturers.map((l) => l.name).join(', ') })} offeringIdOf={(o) => o.id} />}
        </TabsContent>

        {readsRekap && term && (
          <TabsContent value="rekap-absensi">
            <KelasAbsensi cohortId={id} termId={term.id} />
          </TabsContent>
        )}
      </Tabs>

      {adding && <AddToKelasDialog kelas={cohort} onClose={() => setAdding(false)} />}
      {askOff && planRow && (
        <ConfirmDialog
          title="Buat kelas kuliah dengan semester yang berbeda dari usulan?"
          description={plan.offProposal ?? ''}
          confirmLabel="Ya, buat kelas kuliahnya"
          pending={generate.isPending}
          onConfirm={() => generate.mutate([{ cohortId: id, semester: plan.picked }], { onSettled: () => { setAskOff(false); setPick(null) } })}
          onClose={() => setAskOff(false)}
        />
      )}
    </div>
  )
}

// The kelas's name, jurusan, programs, intake and semester in the term shown, and the term picker
function KelasHeader({
  cohort,
  term,
  terms,
  semester,
  onTerm,
}: {
  cohort: components['schemas']['Cohort']
  term: Term | undefined
  terms: Term[] | undefined
  semester: number
  onTerm: (termId: string) => void
}) {
  return (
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
      {terms && term && (
        <Select value={term.id} onValueChange={onTerm}>
          <SelectTrigger className="w-52" aria-label="Semester">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {terms.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  )
}
