import { describe, expect, it } from 'vitest'
import type { components } from '@/lib/api/schema'
import { kelasPlan } from './kelas-plan'

type Term = components['schemas']['Term']
type PlanRow = components['schemas']['ClassPlanRow']
type Offering = components['schemas']['ClassOffering']

const term = (o: Partial<Term> = {}): Term => ({ id: 't1', academicYear: 2026, kind: 'ganjil', name: '2026/2027 Ganjil', isActive: true, startsOn: null, endsOn: null, closed: false, ...o })
const cohort = { id: 'k1', name: 'HK 2025 A', intakeYear: 2025, intakeWave: 'reguler', currentSemester: 2, studentCount: 10, inHouseCount: 8 } as components['schemas']['Cohort']
const row = (o: Partial<PlanRow> = {}): PlanRow => ({
  cohort: { id: 'k1', name: 'HK 2025 A' },
  programs: ['d3'],
  emptyPrograms: [],
  cutiPrograms: [],
  activeStudents: 8,
  trainingStudents: 0,
  currentSemester: 3,
  proposedSemester: 2,
  intakeSemester: 2,
  maxSemester: 6,
  generated: false,
  jurusanId: 'j1',
  missingCourses: 0,
  packageCourses: 5,
  existingClasses: 0,
  bySemester: [{ semester: 5, emptyPrograms: ['d3'], packageCourses: 0 }],
  ...o,
})
const offering = (o: Partial<Offering> = {}) => ({ cohort: { id: 'k1', name: 'HK 2025 A' }, semester: 2, cancelled: false, ...o }) as Offering
const T = term()
const plan = (o: Partial<Parameters<typeof kelasPlan>[0]> = {}) => kelasPlan({ cohort, term: T, terms: [T], row: row(), planLoaded: true, offerings: [], pick: null, ...o })

describe('kelasPlan', () => {
  it('runs Buat kelas kuliah for the proposal without asking', () => {
    expect(plan()).toMatchObject({
      canEdit: true,
      locked: null,
      picked: 2,
      reopened: false,
      run: { proposed: 2, semesters: [1, 2, 5], canRun: true, asks: false, sameSemester: false, intakeNote: null },
      noClasses: null,
      missing: null,
      offProposal: null,
    })
  })

  it('asks first for a semester other than the proposal, from that semester’s kurikulum', () => {
    const p = plan({ pick: '5' })
    expect(p.picked).toBe(5)
    expect(p.run).toMatchObject({ canRun: false, asks: true, intakeNote: 'Menurut tahun masuknya, kelas ini sekarang di semester 2, bukan 5.' })
    // The reason follows the pick, the link to fill the kurikulum the proposal
    expect(p.noClasses).toEqual({ reason: 'Kelas kuliah belum bisa dibuat: kurikulum semester 5 untuk program kelas ini masih kosong.', fill: null })
    expect(p.offProposal).toBe(
      'HK 2025 A: semester ke-5 (usulan ke-2). Kelas kuliahnya dibuat dari kurikulum semester yang dipilih, dan semesternya baru bisa diganti lagi setelah semua kelas kuliahnya dibatalkan.',
    )
    expect(plan({ pick: '1' }).run).toMatchObject({ canRun: true, asks: true })
  })

  it('for a reopened kelas, asks always and refuses the same semester, whose cancelled classes stay', () => {
    const offerings = [offering({ cancelled: true })]
    const p = plan({ row: row({ generated: true }), offerings })
    expect(p.reopened).toBe(true)
    expect(p.run).toMatchObject({ canRun: false, asks: true, sameSemester: true, intakeNote: null })
    const other = plan({ row: row({ generated: true }), offerings, pick: '1' })
    expect(other.run).toMatchObject({ canRun: true, asks: true, sameSemester: false })
    expect(other.offProposal).toContain('Kelas kuliah yang dibatalkan di kelas HK 2025 A akan dihapus')
    // Classes not loaded yet: not reopened
    expect(plan({ row: row({ generated: true }), offerings: undefined }).run).toBeNull()
  })

  it('offers no run once generated, with no one In house, or for a term that is locked or waits for another to start', () => {
    expect(plan({ row: row({ generated: true }), offerings: [offering()] }).run).toBeNull()
    expect(plan({ cohort: { ...cohort, inHouseCount: 0 } }).run).toBeNull()
    const closed = term({ isActive: false, closed: true })
    expect(plan({ term: closed, terms: [closed] })).toMatchObject({ canEdit: false, locked: '2026/2027 Ganjil sudah lewat, jadi hanya bisa dilihat.', run: null })
    const next = term({ isActive: false })
    expect(plan({ term: next, terms: [next] })).toMatchObject({ startTermFirst: true, run: null, noClasses: null })
  })

  it('without a plan row, picks nothing and says when the intake starts later', () => {
    const later = { ...cohort, intakeYear: 2027 }
    const p = plan({ cohort: later, row: undefined })
    expect(p.picked).toBeNaN()
    expect(p.run).toBeNull()
    expect(p.offProposal).toBeNull()
    expect(p.beforeIntake).toBe('Kelas ini baru mulai kuliah di Ganjil 2027/2028, setelah semester ini. Kelas kuliahnya dibuat di semester itu.')
    expect(plan({ cohort: later, row: undefined, planLoaded: false }).beforeIntake).toBeNull()
  })

  it('links an empty kurikulum to fill, for the first empty program of the proposed semester', () => {
    expect(plan({ row: row({ packageCourses: 0, emptyPrograms: ['d3'] }) }).noClasses).toEqual({
      reason: 'Kelas kuliah belum bisa dibuat: kurikulum semester 2 untuk program kelas ini masih kosong.',
      fill: { jurusanId: 'j1', level: 'd3', semester: 2 },
    })
    expect(plan({ row: row({ packageCourses: 0, emptyPrograms: ['d3'] }), offerings: [offering()] }).noClasses).toBeNull()
    // Another reason, with courses in the kurikulum: nothing to fill
    expect(plan({ row: row({ proposedSemester: 7, emptyPrograms: ['d3'] }) }).noClasses).toEqual({
      reason: 'Kelas kuliah tidak dibuat: kelas ini sudah melewati semester terakhir programnya (semester ke-6).',
      fill: null,
    })
  })

  it('offers the new mata kuliah of a generated kelas', () => {
    expect(plan({ row: row({ generated: true, missingCourses: 3 }), offerings: [offering()] }).missing).toEqual({ count: 3, semester: 2 })
    expect(plan({ row: row({ missingCourses: 3 }) }).missing).toBeNull()
  })

  it('takes the semester from the classes, then the plan, then the kelas', () => {
    expect(plan({ offerings: [offering({ semester: 4 })] }).semester).toBe(4)
    expect(plan().semester).toBe(2)
    expect(plan({ row: undefined }).semester).toBe(2)
    expect(plan({ row: undefined, cohort: { ...cohort, currentSemester: 7 } }).semester).toBe(7)
  })

  it('without a term, offers nothing', () => {
    expect(plan({ term: undefined })).toMatchObject({ canEdit: false, locked: null, startTermFirst: false, beforeIntake: null, run: null, noClasses: null, missing: null })
  })
})
