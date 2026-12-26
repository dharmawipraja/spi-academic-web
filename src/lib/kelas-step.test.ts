import { describe, expect, it } from 'vitest'
import type { components } from '@/lib/api/schema'
import { kelasStepRow } from './kelas-step'

type PlanRow = components['schemas']['ClassPlanRow']
type Offering = components['schemas']['ClassOffering']

const row = (o: Partial<PlanRow> = {}): PlanRow => ({
  cohort: { id: 'k1', name: 'HK 2025 A' },
  programs: ['d3'],
  emptyPrograms: [],
  cutiPrograms: [],
  activeStudents: 8,
  trainingStudents: 0,
  currentSemester: 1,
  proposedSemester: 2,
  intakeSemester: 2,
  maxSemester: 6,
  generated: false,
  jurusanId: 'j1',
  missingCourses: 0,
  packageCourses: 5,
  existingClasses: 0,
  bySemester: [{ semester: 1, emptyPrograms: [], packageCourses: 4 }, { semester: 3, emptyPrograms: [], packageCourses: 0 }, { semester: 5, emptyPrograms: ['d3'], packageCourses: 0 }],
  ...o,
})
const offering = (o: Partial<Offering> = {}) => ({ cohort: { id: 'k1', name: 'HK 2025 A' }, semester: 2, cancelled: false, ...o }) as Offering
const made = [offering()]
const cancelled = [offering({ cancelled: true })]
const step = (o: { row?: Partial<PlanRow>; offerings?: Offering[]; pick?: string; canEdit?: boolean } = {}) =>
  kelasStepRow(row(o.row), o.offerings ?? [], o.pick, o.canEdit ?? true)

describe('kelasStepRow', () => {
  it('a kelas with no classes yet runs for its proposal', () => {
    expect(step()).toEqual({ semester: 2, reopened: false, runs: true, semesters: [1, 2, 5], intakeNote: null, state: { kind: 'ready' } })
  })

  it('everything follows the semester staff pick', () => {
    expect(step({ pick: '1' })).toMatchObject({ semester: 1, runs: true, state: { kind: 'ready' }, intakeNote: 'Menurut tahun masuknya, kelas ini sekarang di semester 2, bukan 1.' })
    expect(step({ pick: '5' })).toMatchObject({ runs: false, state: { kind: 'empty', programs: ['d3'], semester: 5 } })
    expect(step({ row: { proposedSemester: 3, packageCourses: 0 } })).toMatchObject({ runs: false, semesters: [1, 2, 3, 5], state: { kind: 'none', reason: 'Semester magang, tanpa kelas kuliah' } })
  })

  it('one program with an empty kurikulum is named, and the others still get their classes', () => {
    expect(step({ row: { programs: ['d1', 'd3'], emptyPrograms: ['d1'] } })).toMatchObject({ runs: true, state: { kind: 'empty', programs: ['d1'], semester: 2 } })
  })

  it('says why a kelas gets none', () => {
    expect(step({ row: { proposedSemester: 7 } })).toMatchObject({ runs: false, state: { kind: 'none', reason: 'Sudah melewati semester terakhir program' } })
    const none = { activeStudents: 0, programs: [] as PlanRow['programs'], packageCourses: 0 }
    expect(step({ row: { ...none, trainingStudents: 3 } })).toMatchObject({ runs: false, semesters: null, state: { kind: 'none', reason: 'Semua mahasiswanya sedang magang' } })
  })

  it('a kelas whose classes were cancelled and whose students are all on Cuti is not said to be on magang', () => {
    const cuti = { activeStudents: 0, programs: [] as PlanRow['programs'], cutiPrograms: ['d3'] as PlanRow['cutiPrograms'], packageCourses: 0, generated: true, intakeSemester: null }
    expect(step({ row: cuti, offerings: cancelled }).state).toEqual({ kind: 'none', reason: 'Tidak ada mahasiswanya yang In house' })
  })

  it('a kelas with its classes is done, or has new mata kuliah in the kurikulum', () => {
    const own = { generated: true, intakeSemester: null }
    expect(step({ row: own, offerings: made })).toEqual({ semester: 2, reopened: false, runs: false, semesters: null, intakeNote: null, state: { kind: 'done' } })
    expect(step({ row: { ...own, missingCourses: 2 }, offerings: made }).state).toEqual({ kind: 'missing', count: 2 })
    // Its kurikulum emptied since: nothing to add
    expect(step({ row: { ...own, missingCourses: 0, packageCourses: 0, emptyPrograms: ['d3'] }, offerings: made }).state).toEqual({ kind: 'empty', programs: ['d3'], semester: 2 })
    // A pick left on the screen doesn't move a kelas that has its classes
    expect(step({ row: own, offerings: made, pick: '5' }).state).toEqual({ kind: 'done' })
  })

  it('a reopened kelas (every class cancelled) runs for another semester only', () => {
    const own = { generated: true, intakeSemester: null }
    expect(step({ row: own, offerings: cancelled })).toMatchObject({ reopened: true, runs: false, semesters: [1, 2, 5], state: { kind: 'cancelled' } })
    expect(step({ row: own, offerings: cancelled, pick: '1' })).toMatchObject({ reopened: true, runs: true, state: { kind: 'ready' } })
  })

  it('a term that can only be looked at offers no pick and asks for none', () => {
    expect(step({ canEdit: false })).toMatchObject({ semesters: null, state: { kind: 'ready' } })
    expect(step({ row: { generated: true, intakeSemester: null }, offerings: cancelled, canEdit: false })).toMatchObject({ semesters: null, state: { kind: 'ready' } })
  })
})
