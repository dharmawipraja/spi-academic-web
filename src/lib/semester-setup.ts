import type { components } from '@/lib/api/schema'
import { formatTanggal } from '@/lib/format'

type Term = components['schemas']['Term']
type ClassPlanRow = components['schemas']['ClassPlanRow']
type ClassOffering = components['schemas']['ClassOffering']
type GenerateItem = components['schemas']['GenerateClassesResult']['items'][number]

export type StepKey = 'tanggal' | 'kelas' | 'mata_kuliah' | 'dosen' | 'jadwal' | 'mulai'
export type SetupStep = { key: StepKey; title: string; done: boolean; summary: string }
type Input = { term: Term; plan: ClassPlanRow[]; offerings: ClassOffering[]; anyActiveTerm: boolean }

export const canGetClasses = (r: ClassPlanRow): boolean =>
  r.activeStudents > 0 && r.proposedSemester <= r.maxSemester && r.packageCourses > 0

export const editable = (term: Term): boolean => !term.closed

/** Q1: Buat mata kuliah needs a running semester, so step 2 explains it when none runs */
export const needsActiveTerm = (i: Input): boolean => !i.anyActiveTerm && !i.term.isActive

const rank = (t: Term): number => t.academicYear * 2 + (t.kind === 'genap' ? 1 : 0)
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

export function setupSteps(input: Input): SetupStep[] {
  const { term, plan, offerings } = input
  const withStudents = plan.filter((r) => r.activeStudents > 0)
  const getting = plan.filter(canGetClasses)
  // A kelas mixes programs: one program's empty kurikulum leaves its students with no class, even when another's is filled
  const emptyKurikulum = withStudents.filter((r) => r.emptyPrograms.length > 0).length
  const generated = plan.filter((r) => r.generated)
  const newCourses = generated.filter((r) => r.missingCourses > 0).length
  const notMade = getting.filter((r) => !r.generated).length
  const mataKuliahDone = withStudents.length > 0 && generated.length > 0 && emptyKurikulum === 0 && newCourses === 0
  const mataKuliahWrong = [emptyKurikulum && `${emptyKurikulum} kelas kurikulumnya kosong`, newCourses && `${newCourses} kelas ada mata kuliah baru di kurikulum`]
    .filter(Boolean)
    .join(' · ')

  const live = offerings.filter((o) => !o.cancelled)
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
      key: 'tanggal',
      title: 'Tentukan tanggal',
      done: true,
      summary: term.startsOn && term.endsOn ? `${formatTanggal(term.startsOn)} – ${formatTanggal(term.endsOn)}` : 'Tanggal belum diisi',
    },
    {
      key: 'kelas',
      title: 'Cek kelas yang ikut',
      done: getting.length > 0 && notMade === 0,
      summary:
        notMade > 0
          ? `${notMade} dari ${getting.length} kelas belum dibuat kelas kuliahnya`
          : getting.length > 0
            ? `${getting.length} kelas · ${getting.reduce((n, r) => n + r.activeStudents, 0)} mahasiswa`
            : withStudents.length > 0
              ? 'Kurikulum kelasnya masih kosong'
              : 'Belum ada kelas dengan mahasiswa In house',
    },
    {
      key: 'mata_kuliah',
      title: 'Kelas kuliah tiap kelas',
      done: mataKuliahDone,
      summary: mataKuliahDone
        ? 'Kelas kuliah semua kelas sudah dibuat'
        : mataKuliahWrong || 'Kelas kuliah belum dibuat',
    },
    { key: 'dosen', title: 'Pilih dosen', done: live.length > 0 && noDosen === 0, summary: lack(noDosen, 'dosennya') },
    { key: 'jadwal', title: 'Atur jadwal & ruang', done: live.length > 0 && noJadwal === 0, summary: lack(noJadwal, 'jadwalnya') },
    { key: 'mulai', title: 'Mulai semester', done: term.isActive || term.closed, summary: term.closed ? 'Semester sudah selesai' : term.isActive ? 'Semester sudah berjalan' : 'Semester belum dimulai' },
  ]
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
 * Null when every kelas keeps its proposal.
 */
export function offProposalWarning(runs: { name: string; semester: number; proposed: number }[]): string | null {
  const off = runs.filter((r) => r.semester !== r.proposed)
  if (!off.length) return null
  const list = off.map((r) => `${r.name}: semester ke-${r.semester} (usulan ke-${r.proposed})`).join('; ')
  return `${list}. Kelas kuliahnya dibuat dari kurikulum semester yang dipilih, dan semesternya baru bisa diganti lagi setelah semua kelas kuliahnya dibatalkan.`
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
