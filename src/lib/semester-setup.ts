import type { components } from '@/lib/api/schema'
import { formatTanggal } from '@/lib/format'
import { SEMESTER_KIND_LABELS, SEMESTER_KINDS } from '@/lib/labels'

type Term = components['schemas']['Term']
type ClassPlanRow = components['schemas']['ClassPlanRow']
type ClassOffering = components['schemas']['ClassOffering']
type GenerateItem = components['schemas']['GenerateClassesResult']['items'][number]

// Four steps (2026-11-27): the dates are set when the semester is made, so they are a line above the steps, not a step;
// "which kelas take part" and "their kelas kuliah" were one page and are one step
export type StepKey = 'kelas' | 'dosen' | 'jadwal' | 'mulai'
export type SetupStep = { key: StepKey; title: string; done: boolean; summary: string }
type Input = { term: Term; plan: ClassPlanRow[]; offerings: ClassOffering[]; anyActiveTerm: boolean }

export const canGetClasses = (r: ClassPlanRow): boolean =>
  r.activeStudents > 0 && r.proposedSemester <= r.maxSemester && r.packageCourses > 0

// The semester picker shows for any kelas with In house students, even when the proposal has no kuliah (a D3 kelas back
// from magang a term late is proposed 3), so staff can always send the right one (SAK-92)
export const canPickSemester = (r: ClassPlanRow): boolean => r.activeStudents > 0 && r.programs.length > 0

// A kelas with no classes yet is proposed the semester typed on it, which never moves on by itself: say so when its intake
// reaches another one this term (SAK-92)
export const intakeNote = (r: ClassPlanRow, picked: number): string | null =>
  r.intakeSemester !== null && r.intakeSemester !== picked ? `Menurut tahun masuknya, kelas ini sekarang di semester ${r.intakeSemester}, bukan ${picked}.` : null

/**
 * The plan row as if proposed for semester n, from the plan's per-semester kurikulum state, so Buat kelas kuliah's status,
 * "kosong" line and Siap dibuat follow the semester staff pick (SAK-41). The row itself for the proposed semester.
 */
export function atSemester(r: ClassPlanRow, n: number): ClassPlanRow {
  const s = r.bySemester.find((x) => x.semester === n)
  if (n === r.proposedSemester || !s) return r
  return { ...r, proposedSemester: n, emptyPrograms: s.emptyPrograms, packageCourses: s.packageCourses }
}

// Every class this term made for the kelas is cancelled: Buat kelas kuliah takes another semester for it (the same one
// makes nothing, as cancelled classes stay)
export const allCancelled = (r: ClassPlanRow, offerings: ClassOffering[]): boolean =>
  r.generated && !offerings.some((o) => o.cohort.id === r.cohort.id && !o.cancelled)

// A kelas Buat kelas kuliah still has to run for: never run this term, or every class it made was cancelled
export const needsClasses = (r: ClassPlanRow, offerings: ClassOffering[]): boolean => canGetClasses(r) && (!r.generated || allCancelled(r, offerings))

// The semester picker's choices: semesters with kuliah for at least one program of the kelas (a magang or tugas akhir
// semester has no mata kuliah, so Buat kelas kuliah skips it), plus the current pick
export const kuliahSemesters = (r: ClassPlanRow, picked: number): number[] =>
  Array.from({ length: r.maxSemester }, (_, i) => i + 1).filter((n) => n === picked || r.programs.some((l) => SEMESTER_KINDS[l][n - 1] === 'kuliah'))

// The magang or tugas akhir semester a kelas's programs are all in, which has no kelas kuliah ("magang", "magang dan tugas akhir"); null otherwise
export function noKuliahKinds(r: ClassPlanRow): string | null {
  if (r.packageCourses > 0 || r.emptyPrograms.length > 0 || r.proposedSemester > r.maxSemester) return null
  const kinds = new Set(r.programs.map((l) => SEMESTER_KINDS[l][r.proposedSemester - 1]).filter((k) => k && k !== 'kuliah'))
  return kinds.size ? [...kinds].map((k) => SEMESTER_KIND_LABELS[k!]).join(' dan ') : null
}

const rank = (t: Term): number => t.academicYear * 2 + (t.kind === 'genap' ? 1 : 0)

/**
 * A kelas whose intake begins after the term (Reguler from the Ganjil of its year, Non-reguler from the Genap) has no
 * classes there, and the API leaves it out of that term's plan (SAK-96). The line that says why, or null.
 */
export function beforeIntakeNote(term: Pick<Term, 'academicYear' | 'kind'>, k: { intakeYear: number; intakeWave: string }): string | null {
  const nonReguler = k.intakeWave === 'non_reguler'
  if (k.intakeYear * 2 + (nonReguler ? 1 : 0) <= rank(term as Term)) return null
  return `Kelas ini baru mulai kuliah di ${nonReguler ? 'Genap' : 'Ganjil'} ${k.intakeYear}/${k.intakeYear + 1}, setelah semester ini. Kelas kuliahnya dibuat di semester itu.`
}
// A term ranked before a started one (active or closed) can never start: the API refuses Mulai with TERM_OLDER
const olderThanStarted = (term: Term, terms: Term[]): boolean =>
  !term.isActive && !term.closed && terms.some((t) => (t.isActive || t.closed) && rank(t) > rank(term))

// Why a term's classes, dosen and jadwal can only be looked at; null when they can still be prepared
export function lockedNote(term: Term, terms: Term[]): string | null {
  if (term.closed) return `${term.name} sudah lewat, jadi hanya bisa dilihat.`
  if (olderThanStarted(term, terms)) return `${term.name} lebih lama dari semester yang sudah berjalan, jadi tidak bisa dimulai dan hanya bisa dilihat.`
  return null
}
export const editable = (term: Term, terms: Term[] = []): boolean => lockedNote(term, terms) === null

/** Q1: Buat mata kuliah needs a running semester, so step 2 explains it when none runs */
export const needsActiveTerm = (i: Input): boolean => !i.anyActiveTerm && !i.term.isActive

const DAY = 86_400_000

export function nextTermCard(terms: Term[], todayIso: string):
  | { kind: 'siapkan'; term: Term }
  | { kind: 'saatnya' }
  | null {
  const active = terms.find((t) => t.isActive)
  const upcoming = terms
    .filter((t) => !t.isActive && !t.closed && (!active || rank(t) > rank(active)))
    .sort((a, b) => rank(a) - rank(b))[0]
  if (upcoming) return { kind: 'siapkan', term: upcoming }
  if (active?.endsOn && (Date.parse(active.endsOn) - Date.parse(todayIso)) / DAY <= 60) return { kind: 'saatnya' }
  return null
}

// Ubah tanggal of a running term whose start moves earlier, to before today WITA: the API makes the meetings of the days
// added that already went by, with nobody marked present
export const pastMeetingsWarning = (term: Term, startsOn: string, todayIso: string): string | null =>
  term.isActive && !term.closed && term.startsOn && startsOn && startsOn < term.startsOn && startsOn < todayIso
    ? 'Pertemuan untuk tanggal yang sudah lewat akan dibuat di setiap kelas kuliah, dengan absensi kosong.'
    : null

/**
 * Its twin for an earlier end on a running term (SAK-74): meetings after the end go (an edited one is flagged perlu
 * dicek), and the API refuses an end before a held meeting or one with absensi
 */
export const endMeetingsWarning = (term: Term, endsOn: string): string | null =>
  term.isActive && !term.closed && term.endsOn && endsOn && endsOn < term.endsOn
    ? 'Pertemuan setelah tanggal selesai ini dihapus dari setiap kelas kuliah, kecuali yang sudah diubah: itu ditandai perlu dicek. Pertemuan yang sudah lewat atau sudah ada absensinya setelah tanggal ini membuat simpan ditolak.'
    : null

// What Mulai of this term also does that can't be undone: every earlier term not started yet is closed without ever
// running (the API closes skipped terms), and a start date far ahead may be a mistyped year
export function startWarnings(term: Term, terms: Term[], todayIso: string): string[] {
  const skipped = terms
    .filter((t) => t.id !== term.id && !t.isActive && !t.closed && rank(t) < rank(term))
    .sort((a, b) => rank(a) - rank(b))
    .map((t) => `${t.name} belum dimulai dan akan ditutup tanpa pernah berjalan; kelas kuliahnya tidak bisa dipakai lagi.`)
  const far = term.startsOn && (Date.parse(term.startsOn) - Date.parse(todayIso)) / DAY > 60
    ? [`Tanggal mulainya ${formatTanggal(term.startsOn!)}, lebih dari 60 hari lagi. Pastikan semesternya benar, karena Mulai semester tidak bisa diurungkan.`]
    : []
  return [...skipped, ...far]
}

export function setupSteps(input: Input): SetupStep[] {
  const { term, plan, offerings } = input
  const withStudents = plan.filter((r) => r.activeStudents > 0)
  const getting = plan.filter(canGetClasses)
  const made = plan.filter((r) => r.generated && !allCancelled(r, offerings))
  // A kelas mixes programs: one program's empty kurikulum leaves its students with no class, even when another's is filled
  const emptyKurikulum = withStudents.filter((r) => r.emptyPrograms.length > 0).length
  const newCourses = made.filter((r) => r.missingCourses > 0).length
  const notMade = getting.filter((r) => needsClasses(r, offerings)).length
  const live = offerings.filter((o) => !o.cancelled)
  const problems = [
    notMade && `${notMade} dari ${getting.length} kelas belum dibuat kelas kuliahnya`,
    emptyKurikulum && `${emptyKurikulum} kelas kurikulumnya kosong`,
    newCourses && `${newCourses} kelas ada mata kuliah baru di kurikulum`,
  ].filter(Boolean).join(' · ')
  // Every kelas with students in a semester without kuliah (magang, tugas akhir): nothing to make (SAK-102)
  const noKuliah = withStudents.map(noKuliahKinds)
  const allNoKuliah = withStudents.length > 0 && getting.length === 0 && noKuliah.every(Boolean)
  const kinds = [...new Set(noKuliah.flatMap((k) => k?.split(' dan ') ?? []))]
  const kelasDone = (getting.length > 0 || allNoKuliah) && !problems
  // The first semester ever: kelas kuliah can only be made while a semester runs, so staff start this one first
  const startFirst = needsActiveTerm(input) && notMade > 0

  const lack = (n: number, what: string) =>
    live.length === 0
      ? 'Belum ada kelas kuliah'
      : n === 0
        ? `Semua kelas kuliah sudah ada ${what}`
        : `${n} dari ${live.length} kelas kuliah belum ada ${what}`
  const noDosen = live.filter((o) => o.lecturers.length === 0).length
  const noJadwal = live.filter((o) => o.slots.length === 0).length

  return [
    {
      key: 'kelas',
      title: 'Buat kelas kuliah',
      done: kelasDone,
      summary: startFirst
        ? 'Mulai semester dulu (langkah 4): kelas kuliah baru bisa dibuat saat ada semester berjalan'
        : problems
          || (made.length
            ? `${made.length} kelas · ${live.length} kelas kuliah · ${made.reduce((n, r) => n + r.activeStudents, 0)} mahasiswa`
            : allNoKuliah
              ? `Semua kelas sedang di semester ${kinds.join(' atau ')}, tanpa mata kuliah`
              : withStudents.length > 0
                ? 'Kurikulum kelasnya masih kosong'
              : 'Belum ada kelas dengan mahasiswa In house'),
    },
    { key: 'dosen', title: 'Pilih dosen', done: live.length > 0 && noDosen === 0, summary: lack(noDosen, 'dosennya') },
    { key: 'jadwal', title: 'Atur jadwal & ruang', done: live.length > 0 && noJadwal === 0, summary: lack(noJadwal, 'jadwalnya') },
    {
      key: 'mulai',
      title: 'Mulai semester',
      done: term.isActive || term.closed,
      summary: term.closed ? 'Semester sudah selesai' : term.isActive ? 'Semester sudah berjalan' : term.startsOn ? `Mulai pada tanggal mulainya, ${formatTanggal(term.startsOn)}` : 'Semester belum dimulai',
    },
  ]
}

// What each step asks, shown under the step staff are on (the others show only their state)
export const STEP_HELP: Record<StepKey, string> = {
  kelas: 'Kelas kuliah dibuat dari kurikulum tiap program di kelas. Mahasiswa otomatis ikut kelas kuliah programnya, tidak perlu dimasukkan satu per satu.',
  dosen: 'Pilih dosen tiap kelas kuliah. Isi dosen otomatis mengisi yang dosennya jelas dari daftar mata kuliah dosen; sisanya dipilih satu per satu.',
  jadwal: 'Klik kotak kosong di jadwal mingguan tiap kelas, lalu pilih kelas kuliah dan ruangnya. Tanda oranye berarti dosen atau ruang sudah dipakai di jam itu.',
  mulai: 'Tutup dulu semester yang sedang berjalan lewat Tutup semester, lalu mulai semester ini pada tanggal mulainya. Setelah dimulai, dosen melihat jadwalnya dan bisa mengisi absensi dan nilai.',
}

/** After Buat mata kuliah: one line for the kelas that got classes ("2 kelas: 7 mata kuliah dibuat; 1 dilewati"), and one "kelas: reason" line per skip */
export function generateSummary(items: GenerateItem[]): { summary: string | null; skips: string[] } {
  const made = items.filter((r) => !r.skipped)
  const skips = items.filter((r) => r.skipped).map((r) => `${r.cohort.name}: ${r.skipped}`)
  const created = made.reduce((n, r) => n + r.offeringsCreated, 0)
  return { summary: made.length ? `${made.length} kelas: ${created} kelas kuliah dibuat${skips.length ? `; ${skips.length} dilewati` : ''}` : null, skips }
}

/**
 * Buat mata kuliah for kelas whose semester staff changed from the proposal: the classes come from that semester's
 * kurikulum, and the kelas can't change semester again until every one of them is cancelled, so the page asks first.
 * A reopened kelas (all its classes this term cancelled) loses those cancelled classes: the API deletes them first.
 * Null when every kelas keeps its proposal.
 */
export function offProposalWarning(runs: { name: string; semester: number; proposed: number; reopened?: boolean }[]): string | null {
  const off = runs.filter((r) => r.semester !== r.proposed)
  if (!off.length) return null
  const list = off.map((r) => `${r.name}: semester ke-${r.semester} (usulan ke-${r.proposed})`).join('; ')
  const gone = off.filter((r) => r.reopened).map((r) => r.name).join(', ')
  return `${list}. Kelas kuliahnya dibuat dari kurikulum semester yang dipilih, dan semesternya baru bisa diganti lagi setelah semua kelas kuliahnya dibatalkan.${gone ? ` Kelas kuliah yang dibatalkan di kelas ${gone} akan dihapus dan tidak bisa dipulihkan lagi dengan Pulihkan.` : ''}`
}

/**
 * Why a kelas can't get its mata kuliah made this term, for the Kelas page, which otherwise shows no button and no reason.
 * Classes are made only for In house members (a magang student sits in none), from a kurikulum with courses, up to the
 * programs' last semester. Null when Buat mata kuliah can run.
 */
export function noClassesReason(k: { studentCount: number; inHouseCount: number }, row?: ClassPlanRow): string | null {
  if (k.studentCount === 0) return 'Kelas ini belum punya mahasiswa. Tambahkan mahasiswanya di tab Mahasiswa, lalu buat kelas kuliahnya.'
  if (k.inHouseCount === 0) {
    return row?.trainingStudents
      ? `Kelas kuliah belum bisa dibuat: ${row.trainingStudents} mahasiswanya sedang magang, dan kelas kuliah hanya diikuti mahasiswa In house. Buat setelah ada yang kembali In house.`
      : 'Kelas kuliah belum bisa dibuat: tidak ada mahasiswanya yang In house (sedang Cuti atau sudah Keluar). Buat setelah ada yang In house.'
  }
  if (!row) return null
  if (row.proposedSemester > row.maxSemester) return `Kelas kuliah tidak dibuat: kelas ini sudah melewati semester terakhir programnya (semester ke-${row.maxSemester}).`
  const kinds = noKuliahKinds(row)
  if (kinds) return `Kelas kuliah tidak dibuat: semester ${row.proposedSemester} adalah semester ${kinds} untuk program kelas ini, jadi tidak ada mata kuliah.`
  if (row.packageCourses === 0) return `Kelas kuliah belum bisa dibuat: kurikulum semester ${row.proposedSemester} untuk program kelas ini masih kosong.`
  return null
}

/**
 * The programs whose kurikulum puts a course in a semester, for a kelas kuliah of a kelas that mixes programs: only their
 * students sit in it, so the kelas page names them next to it ("untuk D1, D3").
 */
export function coursePrograms(packages: { level: 'd1' | 'd2' | 'd3'; semester: number; courses: { id: string }[] }[], courseId: string, semester: number): ('d1' | 'd2' | 'd3')[] {
  return [...new Set(packages.filter((p) => p.semester === semester && p.courses.some((c) => c.id === courseId)).map((p) => p.level))].sort()
}

/**
 * The programs of a kelas whose students sit in one of its classes: those whose kurikulum (of the kelas's jurusan) holds
 * the course in the class's semester. Undefined when it can't be told (kelas not in the plan, course in no such kurikulum).
 */
export function classPrograms(
  packages: { jurusan: { id: string }; level: 'd1' | 'd2' | 'd3'; semester: number; courses: { id: string }[] }[],
  plan: ClassPlanRow[],
  o: { cohort: { id: string }; course: { id: string }; semester: number },
): ('d1' | 'd2' | 'd3')[] | undefined {
  const row = plan.find((r) => r.cohort.id === o.cohort.id)
  const programs = row && coursePrograms(packages.filter((p) => p.jurusan.id === row.jurusanId), o.course.id, o.semester).filter((l) => row.programs.includes(l))
  return programs?.length ? programs : undefined
}

/** Mulai semester's summary: what the semester starts with */
export function startSummary(plan: ClassPlanRow[], offerings: ClassOffering[]): { label: string; value: number }[] {
  const made = plan.filter((r) => r.generated && !allCancelled(r, offerings))
  const live = offerings.filter((o) => !o.cancelled)
  return [
    { label: 'Kelas yang ikut', value: made.length },
    { label: 'Kelas kuliah', value: live.length },
    { label: 'Mahasiswa', value: made.reduce((n, r) => n + r.activeStudents, 0) },
    { label: 'Dosen', value: new Set(live.flatMap((o) => o.lecturers.map((l) => l.id))).size },
  ]
}

// A semester ends after it starts, as the API checks; a day not filled yet is the form's to ask for
export const termDatesError = (startsOn: string, endsOn: string): string | undefined =>
  startsOn && endsOn && endsOn <= startsOn ? 'Tanggal selesai harus setelah tanggal mulai' : undefined

/** Atur jadwal's line for a slot with no clash: names only what was checked, as a room or dosen not picked yet can't be */
export function freeText(picked: { room: boolean; dosen: boolean }): string {
  if (picked.room && picked.dosen) return '✓ Ruang dan dosen kosong di jam ini'
  if (picked.dosen) return '✓ Dosen kosong di jam ini. Ruang belum dipilih.'
  if (picked.room) return '✓ Ruang kosong di jam ini. Dosen belum dipilih.'
  return '✓ Kelas ini kosong di jam ini. Ruang dan dosen belum dipilih.'
}
