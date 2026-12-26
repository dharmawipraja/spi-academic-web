import type { components } from '@/lib/api/schema'
import { runOffer } from '@/lib/kelas-plan'
import { allCancelled, atSemester, canGetClasses, noKuliahKinds } from '@/lib/semester-setup'

type ClassPlanRow = components['schemas']['ClassPlanRow']
type ClassOffering = components['schemas']['ClassOffering']

/** A kelas's Keadaan on Siapkan semester's Buat kelas kuliah: what is in the way, or that it is ready or done */
export type KelasState =
  | { kind: 'none'; reason: string }
  | { kind: 'cancelled' }
  | { kind: 'empty'; programs: ClassPlanRow['programs']; semester: number }
  | { kind: 'ready' }
  | { kind: 'missing'; count: number }
  | { kind: 'done' }

/**
 * One kelas of the plan on Siapkan semester's Buat kelas kuliah, by the same offer the Kelas page makes (runOffer).
 * `pick` is the semester staff picked, undefined for the proposal; a kelas that has its classes keeps theirs.
 */
export function kelasStepRow(row: ClassPlanRow, offerings: ClassOffering[], pick: string | undefined, canEdit: boolean): {
  /** The semester its classes are made for, or were */
  semester: number
  reopened: boolean
  /** Buat kelas kuliah makes its classes */
  runs: boolean
  /** The semester picker's choices; null where the semester is only shown */
  semesters: number[] | null
  intakeNote: string | null
  state: KelasState | null
} {
  const reopened = allCancelled(row, offerings)
  const needsClasses = !row.generated || reopened
  const semester = needsClasses ? Number(pick ?? row.proposedSemester) : row.proposedSemester
  const offer = needsClasses ? runOffer(row, semester, reopened) : null
  return {
    semester,
    reopened,
    runs: !!offer?.canRun,
    semesters: canEdit ? (offer?.semesters ?? null) : null,
    intakeNote: offer?.intakeNote ?? null,
    state: !offer ? afterRun(row) : canEdit && offer.sameSemester ? { kind: 'cancelled' } : beforeRun(atSemester(row, semester)),
  }
}

// A kelas that still needs its classes, as the semester picked reads it
function beforeRun(r: ClassPlanRow): KelasState | null {
  const reason = whyNone(r)
  if (reason) return { kind: 'none', reason }
  return emptyKurikulum(r) ?? (canGetClasses(r) ? { kind: 'ready' } : null)
}

function afterRun(r: ClassPlanRow): KelasState {
  return emptyKurikulum(r) ?? (r.packageCourses > 0 && r.missingCourses > 0 ? { kind: 'missing', count: r.missingCourses } : { kind: 'done' })
}

const emptyKurikulum = (r: ClassPlanRow): KelasState | null => (r.emptyPrograms.length ? { kind: 'empty', programs: r.emptyPrograms, semester: r.proposedSemester } : null)

// Why a kelas gets no classes, short enough for its table cell; the Kelas page says it in full (noClassesReason)
function whyNone(r: ClassPlanRow): string | null {
  if (r.activeStudents === 0) return r.trainingStudents > 0 ? 'Semua mahasiswanya sedang magang' : 'Tidak ada mahasiswanya yang In house'
  if (r.proposedSemester > r.maxSemester) return 'Sudah melewati semester terakhir program'
  const kinds = noKuliahKinds(r)
  return kinds && `Semester ${kinds}, tanpa kelas kuliah`
}
