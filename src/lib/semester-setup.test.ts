import { describe, expect, it } from 'vitest'
import type { components } from '@/lib/api/schema'
import { formatTanggal } from '@/lib/format'
import { canGetClasses, editable, needsActiveTerm, nextTermCard, setupSteps } from './semester-setup'

type Term = components['schemas']['Term']
type Row = components['schemas']['ClassPlanRow']
type Offering = components['schemas']['ClassOffering']

const term = (o: Partial<Term> = {}): Term =>
  ({ id: 't', academicYear: 2026, kind: 'genap', name: 'Genap 2026/2027', isActive: false, startsOn: '2027-02-01', endsOn: '2027-07-31', closed: false, ...o }) as Term
const row = (o: Partial<Row> = {}): Row =>
  ({ cohort: { id: 'c', name: 'A' }, level: 'd3', activeStudents: 10, trainingStudents: 0, currentSemester: 1, proposedSemester: 2, maxSemester: 6, generated: true, jurusanId: 'j', missingCourses: 0, packageCourses: 5, existingClasses: 5, ...o }) as Row
const off = (o: Partial<Offering> = {}): Offering =>
  ({ cancelled: false, lecturers: [{}], slots: [{}], ...o }) as unknown as Offering
const step = (steps: ReturnType<typeof setupSteps>, key: string) => steps.find((s) => s.key === key)!
const run = (o: { term?: Term; plan?: Row[]; offerings?: Offering[]; anyActiveTerm?: boolean } = {}) =>
  setupSteps({ term: term(), plan: [], offerings: [], anyActiveTerm: true, ...o })

describe('setupSteps', () => {
  it('returns six rows in order with titles', () => {
    expect(run().map((s) => s.title)).toEqual([
      'Tentukan tanggal', 'Cek kelas yang ikut', 'Mata kuliah tiap kelas', 'Pilih dosen', 'Atur jadwal & ruang', 'Mulai semester',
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
    expect(s.summary).toBe('8 dari 20 mata kuliah belum ada dosennya')
  })
  it('mata_kuliah not done with missing kurikulum or missingCourses', () => {
    expect(step(run({ plan: [row(), row({ packageCourses: 0, activeStudents: 5, generated: false })] }), 'mata_kuliah').done).toBe(false)
    expect(step(run({ plan: [row({ missingCourses: 2 })] }), 'mata_kuliah').done).toBe(false)
    expect(step(run({ plan: [row()] }), 'mata_kuliah').done).toBe(true)
  })
  it('kelas not done when a kelas that can get classes has none yet', () => {
    expect(step(run({ plan: [row(), row({ generated: false })] }), 'kelas').done).toBe(false)
  })
  it('kelas not done when every kelas with students has an empty kurikulum', () => {
    const s = step(run({ plan: [row({ packageCourses: 0, generated: false })] }), 'kelas')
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
