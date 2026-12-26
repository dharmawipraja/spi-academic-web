import type { components } from '@/lib/api/schema'
import {
  allCancelled,
  atSemester,
  beforeIntakeNote,
  canGetClasses,
  canPickSemester,
  intakeNote,
  kuliahSemesters,
  lockedNote,
  needsActiveTerm,
  noClassesReason,
  offProposalWarning,
} from '@/lib/semester-setup'

type Cohort = components['schemas']['Cohort']
type Term = components['schemas']['Term']
type ClassPlanRow = components['schemas']['ClassPlanRow']
type ClassOffering = components['schemas']['ClassOffering']
type Level = ClassPlanRow['programs'][number]

export type KelasPlan = {
  /** Why the term can only be looked at; null when it can still be prepared, or there is no term */
  locked: string | null
  canEdit: boolean
  /** The kelas's semester in this term: its classes say it, else the plan's proposal, else the kelas's own */
  semester: number
  /** Every class made this term was cancelled: Buat kelas kuliah runs again, for another semester */
  reopened: boolean
  /** The semester Buat kelas kuliah makes classes for: staff's pick, else the proposal (NaN without a plan row) */
  picked: number
  /** No term runs yet, so this one has to start before its classes are made (Q1) */
  startTermFirst: boolean
  /** A kelas left out of the plan because its intake starts after this term: why */
  beforeIntake: string | null
  /** Buat kelas kuliah, for a kelas that has had no classes this term or had them all cancelled */
  run: {
    proposed: number
    /** The semesters staff can pick from; null when the kelas has no In house program to pick for */
    semesters: number[] | null
    canRun: boolean
    /** Off the proposal, or reopened: the page asks before it runs (offProposal) */
    asks: boolean
    /** Reopened and still on the proposal, which makes nothing: its cancelled classes stay */
    sameSemester: boolean
    intakeNote: string | null
  } | null
  /** Why a kelas with no classes gets none, and the kurikulum to fill when that is the reason */
  noClasses: { reason: string; fill: { jurusanId: string; level: Level; semester: number } | null } | null
  /** Kurikulum mata kuliah a generated kelas has no class for yet */
  missing: { count: number; semester: number } | null
  /** What the page asks before Buat kelas kuliah runs off the proposal; null when it keeps it */
  offProposal: string | null
}

/**
 * What the Kelas page offers for one kelas in one term, from the term, the kelas's row of that term's plan (undefined when
 * the plan left it out or isn't loaded) and its classes (undefined until loaded). pick is staff's semester, null for the
 * proposal. Each panel shows only on a term that can be prepared.
 */
export function kelasPlan(i: {
  cohort: Cohort
  term: Term | undefined
  terms: Term[] | undefined
  row: ClassPlanRow | undefined
  planLoaded: boolean
  offerings: ClassOffering[] | undefined
  pick: string | null
}): KelasPlan {
  const { cohort, term, row } = i
  const items = i.offerings ?? []
  const locked = term ? lockedNote(term, i.terms ?? []) : null
  const canEdit = !!term && locked === null
  const reopened = !!row && !!i.offerings && allCancelled(row, items)
  const picked = Number(i.pick ?? row?.proposedSemester)
  // The plan row as the picked semester reads it (SAK-41), so the button and the reason follow the pick
  const pickedRow = row && atSemester(row, picked)
  const q1 = !!term && needsActiveTerm({ term, plan: [], offerings: [], anyActiveTerm: !!i.terms?.some((t) => t.isActive) })
  const prepares = canEdit && !q1
  const reason = prepares && items.length === 0 ? noClassesReason(cohort, pickedRow) : null
  return {
    locked,
    canEdit,
    semester: items[0]?.semester ?? row?.proposedSemester ?? cohort.currentSemester,
    reopened,
    picked,
    startTermFirst: canEdit && q1 && !!(row?.missingCourses || (row && !row.generated && cohort.inHouseCount > 0)),
    beforeIntake: canEdit && i.planLoaded && !row ? beforeIntakeNote(term, cohort) : null,
    run: prepares && row && (!row.generated || reopened) && cohort.inHouseCount > 0 ? runOffer(row, picked, reopened) : null,
    noClasses: reason ? { reason, fill: cohort.inHouseCount > 0 && row ? emptyKurikulum(row) : null } : null,
    missing: prepares && row?.generated && row.missingCourses > 0 ? { count: row.missingCourses, semester: row.proposedSemester } : null,
    offProposal: row ? offProposalWarning([{ name: cohort.name, semester: picked, proposed: row.proposedSemester, reopened }]) : null,
  }
}

/** Buat kelas kuliah for a kelas that still needs its classes, at the semester picked: the Kelas page's offer and Siapkan semester's (kelas-step.ts) */
export function runOffer(row: ClassPlanRow, picked: number, reopened: boolean): NonNullable<KelasPlan['run']> {
  const proposal = picked === row.proposedSemester
  return {
    proposed: row.proposedSemester,
    semesters: canPickSemester(row) ? kuliahSemesters(row, picked) : null,
    canRun: canGetClasses(atSemester(row, picked)) && !(reopened && proposal),
    asks: reopened || !proposal,
    sameSemester: reopened && canGetClasses(row) && proposal,
    intakeNote: row.generated ? null : intakeNote(row, picked),
  }
}

// The proposed semester's kurikulum to fill, for the first program it is empty for; null when it has courses
function emptyKurikulum(row: ClassPlanRow): { jurusanId: string; level: Level; semester: number } | null {
  const level = row.emptyPrograms[0]
  return row.packageCourses === 0 && level ? { jurusanId: row.jurusanId, level, semester: row.proposedSemester } : null
}
