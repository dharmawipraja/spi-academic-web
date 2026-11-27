import { describe, expect, it } from 'vitest'
import type { components } from '@/lib/api/schema'
import { formatTanggal } from '@/lib/format'
import { canGetClasses, coursePrograms, editable, generateSummary, needsActiveTerm, nextTermCard, noClassesReason, offProposalWarning, setupSteps } from './semester-setup'

type Term = components['schemas']['Term']
type Row = components['schemas']['ClassPlanRow']
type Offering = components['schemas']['ClassOffering']

const term = (o: Partial<Term> = {}): Term =>
  ({ id: 't', academicYear: 2026, kind: 'genap', name: 'Genap 2026/2027', isActive: false, startsOn: '2027-02-01', endsOn: '2027-07-31', closed: false, ...o }) as Term
const row = (o: Partial<Row> = {}): Row =>
  ({ cohort: { id: 'c', name: 'A' }, programs: ['d3'], emptyPrograms: [], cutiPrograms: [], activeStudents: 10, trainingStudents: 0, currentSemester: 1, proposedSemester: 2, maxSemester: 6, generated: true, jurusanId: 'j', missingCourses: 0, packageCourses: 5, existingClasses: 5, ...o }) as Row
const off = (o: Partial<Offering> = {}): Offering =>
  ({ cancelled: false, lecturers: [{}], slots: [{}], ...o }) as unknown as Offering
const step = (steps: ReturnType<typeof setupSteps>, key: string) => steps.find((s) => s.key === key)!
const run = (o: { term?: Term; plan?: Row[]; offerings?: Offering[]; anyActiveTerm?: boolean } = {}) =>
  setupSteps({ term: term(), plan: [], offerings: [], anyActiveTerm: true, ...o })

describe('setupSteps', () => {
  it('returns six rows in order with titles', () => {
    expect(run().map((s) => s.title)).toEqual([
      'Tentukan tanggal', 'Cek kelas yang ikut', 'Kelas kuliah tiap kelas', 'Pilih dosen', 'Atur jadwal & ruang', 'Mulai semester',
    ])
  })
  it('kelas done with 6 rows and 142 students', () => {
    const plan = [24, 24, 24, 24, 23, 23].map((n) => row({ activeStudents: n }))
    const s = step(run({ plan }), 'kelas')
    expect(s.done).toBe(true)
    expect(s.summary).toBe('6 kelas · 142 mahasiswa')
  })
  it('dosen not done with 8 of 20 missing', () => {
    const offerings = Array.from({ length: 20 }, (_, i) => off({ lecturers: i < 8 ? [] : [{}] as Offering['lecturers'] }))
    const s = step(run({ offerings }), 'dosen')
    expect(s.done).toBe(false)
    expect(s.summary).toBe('8 dari 20 kelas kuliah belum ada dosennya')
  })
  it('mata_kuliah not done with missing kurikulum or missingCourses', () => {
    expect(step(run({ plan: [row(), row({ packageCourses: 0, emptyPrograms: ['d3'], activeStudents: 5, generated: false })] }), 'mata_kuliah').done).toBe(false)
    expect(step(run({ plan: [row({ missingCourses: 2 })] }), 'mata_kuliah').done).toBe(false)
    expect(step(run({ plan: [row()] }), 'mata_kuliah').done).toBe(true)
  })
  it('kelas not done when a kelas that can get classes has none yet', () => {
    const s = step(run({ plan: [row(), row({ generated: false }), row({ generated: false })] }), 'kelas')
    expect(s.done).toBe(false)
    expect(s.summary).toBe('2 dari 3 kelas belum dibuat kelas kuliahnya')
  })
  it('mata_kuliah says what is wrong', () => {
    const empty = row({ packageCourses: 0, emptyPrograms: ['d3'], generated: false })
    const missing = row({ missingCourses: 2 })
    expect(step(run({ plan: [row(), empty, empty] }), 'mata_kuliah').summary).toBe('2 kelas kurikulumnya kosong')
    expect(step(run({ plan: [row(), missing] }), 'mata_kuliah').summary).toBe('1 kelas ada mata kuliah baru di kurikulum')
    expect(step(run({ plan: [empty, missing] }), 'mata_kuliah').summary).toBe('1 kelas kurikulumnya kosong · 1 kelas ada mata kuliah baru di kurikulum')
    // A mixed kelas whose D3 kurikulum is empty while D1's has courses: its D3 students would sit in no class
    const halfEmpty = row({ programs: ['d1', 'd3'], emptyPrograms: ['d3'], packageCourses: 3 })
    expect(step(run({ plan: [halfEmpty] }), 'mata_kuliah').summary).toBe('1 kelas kurikulumnya kosong')
    expect(step(run({ plan: [row({ generated: false })] }), 'mata_kuliah').summary).toBe('Kelas kuliah belum dibuat')
    expect(step(run({ plan: [row()] }), 'mata_kuliah').summary).toBe('Kelas kuliah semua kelas sudah dibuat')
  })
  it('kelas not done when every kelas with students has an empty kurikulum', () => {
    const s = step(run({ plan: [row({ packageCourses: 0, emptyPrograms: ['d3'], generated: false })] }), 'kelas')
    expect(s.done).toBe(false)
    expect(s.summary).toBe('Kurikulum kelasnya masih kosong')
  })
  it('nothing to do', () => {
    for (const plan of [[], [row({ activeStudents: 0 })]]) {
      const steps = run({ plan })
      expect(step(steps, 'kelas').done).toBe(false)
      expect(step(steps, 'kelas').summary).toBe('Belum ada kelas dengan mahasiswa In house')
      expect(step(steps, 'mata_kuliah').done).toBe(false)
    }
  })
  it('cancelled classes are ignored; zero live classes is not done', () => {
    const live = off()
    const cancelled = off({ cancelled: true, lecturers: [], slots: [] })
    const steps = run({ offerings: [live, cancelled] })
    expect(step(steps, 'dosen').done).toBe(true)
    expect(step(steps, 'jadwal').done).toBe(true)
    const none = run({ offerings: [cancelled] })
    expect(step(none, 'dosen').done).toBe(false)
    expect(step(none, 'jadwal').done).toBe(false)
  })
  it('mulai and tanggal', () => {
    expect(step(run(), 'mulai').done).toBe(false)
    expect(step(run({ term: term({ isActive: true }) }), 'mulai').done).toBe(true)
    expect(step(run({ term: term({ closed: true }) }), 'mulai').done).toBe(true)
    expect(step(run({ term: term({ isActive: true }) }), 'mulai').summary).toBe('Semester sudah berjalan')
    expect(step(run({ term: term({ closed: true }) }), 'mulai').summary).toBe('Semester sudah selesai')
    const t = step(run(), 'tanggal')
    expect(t.done).toBe(true)
    expect(t.summary).toBe(`${formatTanggal('2027-02-01')} – ${formatTanggal('2027-07-31')}`)
  })
})

describe('helpers', () => {
  it('canGetClasses', () => {
    expect(canGetClasses(row())).toBe(true)
    expect(canGetClasses(row({ activeStudents: 0 }))).toBe(false)
    expect(canGetClasses(row({ proposedSemester: 7 }))).toBe(false)
    expect(canGetClasses(row({ packageCourses: 0 }))).toBe(false)
  })
  it('editable', () => {
    expect(editable(term({ closed: true }))).toBe(false)
    expect(editable(term())).toBe(true)
  })
  it('needsActiveTerm', () => {
    const input = (anyActiveTerm: boolean, isActive = false) => ({ term: term({ isActive }), plan: [], offerings: [], anyActiveTerm })
    expect(needsActiveTerm(input(false))).toBe(true)
    expect(needsActiveTerm(input(true))).toBe(false)
    expect(needsActiveTerm(input(true, true))).toBe(false)
  })
})

describe('nextTermCard', () => {
  const active = term({ id: 'a', academicYear: 2026, kind: 'ganjil', isActive: true, endsOn: '2027-01-31' })
  const next = term({ id: 'n', academicYear: 2026, kind: 'genap' })
  it('siapkan for an upcoming term', () => {
    expect(nextTermCard([active, next], '2026-11-21')).toEqual({ kind: 'siapkan', term: next })
  })
  it('ignores earlier and closed terms', () => {
    const old = term({ id: 'o', academicYear: 2025, kind: 'genap' })
    const closed = term({ id: 'c', closed: true })
    expect(nextTermCard([active, old, closed], '2026-11-21')).toBeNull()
  })
  it('saatnya at 59 days, null at 61', () => {
    expect(nextTermCard([active], '2026-12-03')).toEqual({ kind: 'saatnya' }) // 59 days
    expect(nextTermCard([active], '2026-12-01')).toBeNull() // 61 days
  })
  it('saatnya when the active term already ended; null without endsOn', () => {
    expect(nextTermCard([active], '2027-03-01')).toEqual({ kind: 'saatnya' })
    expect(nextTermCard([{ ...active, endsOn: null }], '2026-11-21')).toBeNull()
  })
  it('upcoming with no active term', () => {
    expect(nextTermCard([next], '2026-11-21')).toEqual({ kind: 'siapkan', term: next })
  })
})

describe('generateSummary', () => {
  type Item = components['schemas']['GenerateClassesResult']['items'][number]
  const item = (name: string, offeringsCreated: number, skipped: string | null = null): Item =>
    ({ cohort: { id: name, name }, semester: 2, offeringsCreated, enrollmentsCreated: 0, skipped }) as Item
  it('one line for all kelas, no skips', () => {
    expect(generateSummary([item('A', 3), item('B', 4)])).toEqual({ summary: '2 kelas: 7 kelas kuliah dibuat', skips: [] })
  })
  it('counts only kelas that were not skipped, and lists each skip', () => {
    expect(generateSummary([item('A', 3), item('B', 0, 'Kurikulum kosong'), item('C', 2)])).toEqual({
      summary: '2 kelas: 5 kelas kuliah dibuat; 1 dilewati',
      skips: ['B: Kurikulum kosong'],
    })
  })
  it('no summary when every kelas was skipped', () => {
    expect(generateSummary([item('A', 0, 'x'), item('B', 0, 'y')])).toEqual({ summary: null, skips: ['A: x', 'B: y'] })
  })
})

describe('offProposalWarning', () => {
  it('is null while every kelas keeps the proposed semester', () => {
    expect(offProposalWarning([{ name: 'A', semester: 2, proposed: 2 }])).toBeNull()
  })
  it('names each kelas changed from the proposal and what that means', () => {
    expect(offProposalWarning([{ name: 'A', semester: 2, proposed: 2 }, { name: 'FBS-26B', semester: 3, proposed: 2 }]))
      .toBe('FBS-26B: semester ke-3 (usulan ke-2). Kelas kuliahnya dibuat dari kurikulum semester yang dipilih, dan semesternya baru bisa diganti lagi setelah semua kelas kuliahnya dibatalkan.')
  })
})

describe('noClassesReason', () => {
  const k = { studentCount: 3, inHouseCount: 2 }
  it('is null when Buat mata kuliah can run', () => {
    expect(noClassesReason(k, row({ proposedSemester: 1, maxSemester: 2, packageCourses: 4 }))).toBeNull()
  })
  it('says why, in the order staff can fix it', () => {
    expect(noClassesReason({ studentCount: 0, inHouseCount: 0 })).toMatch(/belum punya mahasiswa/)
    expect(noClassesReason({ studentCount: 1, inHouseCount: 0 }, row({ trainingStudents: 1 }))).toMatch(/^Kelas kuliah belum bisa dibuat: 1 mahasiswanya sedang magang/)
    expect(noClassesReason({ studentCount: 1, inHouseCount: 0 })).toMatch(/Cuti atau sudah Keluar/)
    expect(noClassesReason(k, row({ proposedSemester: 3, maxSemester: 2 }))).toMatch(/semester terakhir programnya \(semester ke-2\)/)
    expect(noClassesReason(k, row({ proposedSemester: 2, maxSemester: 2, packageCourses: 0 }))).toMatch(/kurikulum semester 2 .* masih kosong/)
  })
})

describe('coursePrograms', () => {
  it('names the programs whose kurikulum has the course in that semester, once each, in order', () => {
    const pkgs = [
      { level: 'd3' as const, semester: 1, courses: [{ id: 'a' }, { id: 'c' }] },
      { level: 'd1' as const, semester: 1, courses: [{ id: 'a' }, { id: 'b' }] },
      { level: 'd1' as const, semester: 2, courses: [{ id: 'c' }] },
    ]
    expect(coursePrograms(pkgs, 'a', 1)).toEqual(['d1', 'd3'])
    expect(coursePrograms(pkgs, 'c', 1)).toEqual(['d3'])
    expect(coursePrograms(pkgs, 'x', 1)).toEqual([])
  })
})
