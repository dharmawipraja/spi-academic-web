import type { components } from '@/lib/api/schema'
import { formatTanggal } from '@/lib/format'

type Term = components['schemas']['Term']
type ClassPlanRow = components['schemas']['ClassPlanRow']
type ClassOffering = components['schemas']['ClassOffering']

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
  const missingKurikulum = withStudents.some((r) => r.proposedSemester <= r.maxSemester && r.packageCourses === 0)
  const generated = plan.filter((r) => r.generated)
  const mataKuliahDone = withStudents.length > 0 && generated.length > 0 && !missingKurikulum && !generated.some((r) => r.missingCourses > 0)

  const live = offerings.filter((o) => !o.cancelled)
  const lack = (n: number, what: string) =>
    live.length === 0
      ? 'Belum ada mata kuliah'
      : n === 0
        ? `Semua mata kuliah sudah ada ${what}`
        : `${n} dari ${live.length} mata kuliah belum ada ${what}`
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
      done: getting.length > 0 && getting.every((r) => r.generated),
      summary:
        getting.length > 0
          ? `${getting.length} kelas · ${getting.reduce((n, r) => n + r.activeStudents, 0)} mahasiswa`
          : withStudents.length > 0
            ? 'Kurikulum kelasnya masih kosong'
            : 'Belum ada kelas dengan mahasiswa In house',
    },
    {
      key: 'mata_kuliah',
      title: 'Mata kuliah tiap kelas',
      done: mataKuliahDone,
      summary: mataKuliahDone
        ? 'Mata kuliah semua kelas sudah dibuat'
        : missingKurikulum
          ? 'Ada kelas yang kurikulumnya kosong'
          : 'Mata kuliah belum dibuat',
    },
    { key: 'dosen', title: 'Pilih dosen', done: live.length > 0 && noDosen === 0, summary: lack(noDosen, 'dosennya') },
    { key: 'jadwal', title: 'Atur jadwal & ruang', done: live.length > 0 && noJadwal === 0, summary: lack(noJadwal, 'jadwalnya') },
    { key: 'mulai', title: 'Mulai semester', done: term.isActive || term.closed, summary: term.isActive || term.closed ? 'Semester sudah berjalan' : 'Semester belum dimulai' },
  ]
}
