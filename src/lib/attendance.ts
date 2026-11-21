import type { components } from '@/lib/api/schema'

export type AttendanceView = components['schemas']['AttendanceView']
export type Status = NonNullable<AttendanceView['students'][number]['status']>
export type Draft = Record<string, Status | null>

export const STATUSES: readonly Status[] = ['hadir', 'izin', 'sakit', 'alpa']
export const ATTENDANCE_LABELS: Record<Status, string> = { hadir: 'Hadir', izin: 'Izin', sakit: 'Sakit', alpa: 'Alpa' }

/** How many of each status, and how many not filled yet. */
export function countStatuses(rows: { status: Status | null }[]): Record<Status | 'empty', number> {
  const out = { hadir: 0, izin: 0, sakit: 0, alpa: 0, empty: 0 }
  for (const r of rows) out[r.status ?? 'empty']++
  return out
}

/** Semua hadir: every student still empty becomes Hadir; a status already set stays. */
export function fillAllHadir(draft: Draft, students: { studentProfileId: string }[]): Draft {
  return { ...draft, ...Object.fromEntries(students.filter((s) => !draft[s.studentProfileId]).map((s) => [s.studentProfileId, 'hadir' as const])) }
}

/** What Simpan sends: only the students whose status differs from the saved list (null empties one). */
export function changedStatuses(saved: Draft, draft: Draft): { studentProfileId: string; status: Status | null }[] {
  return Object.keys(draft).filter((id) => (draft[id] ?? null) !== (saved[id] ?? null)).map((id) => ({ studentProfileId: id, status: draft[id] ?? null }))
}
