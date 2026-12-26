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

// What is written with a meeting's statuses; null (or only spaces, while typing) is not filled
export type Note = 'materi' | 'metode' | 'catatan'
type Notes = Record<Note, string | null>
export const NOTE_LABELS: Record<Note, string> = { materi: 'Materi Pokok', metode: 'Metode Pembelajaran', catatan: 'Catatan' }
const NOTES = Object.keys(NOTE_LABELS) as Note[]
/** Materi Pokok and Metode Pembelajaran are required, Catatan isn't (owner, 2026-12-26) */
export const isRequired = (n: Note): boolean => n !== 'catatan'
const noteText = (v: string | null): string | null => v?.trim() || null

/**
 * Which required notes still have to be filled before Simpan, as the API refuses otherwise (MATERI_METODE_REQUIRED). A
 * meeting with no status and no note at all misses nothing, so a wrong absensi can be emptied.
 */
export function missingNotes(notes: Notes, draft: Draft): Note[] {
  const empty = NOTES.every((n) => !noteText(notes[n])) && Object.values(draft).every((s) => !s)
  return empty ? [] : NOTES.filter((n) => isRequired(n) && !noteText(notes[n]))
}

/**
 * What Simpan sends: the statuses, and each note only when changed here, so a save doesn't wipe one someone else just
 * wrote. Null when nothing changed.
 */
export function attendanceBody(saved: Notes & { draft: Draft }, now: Notes & { draft: Draft }) {
  const statuses = changedStatuses(saved.draft, now.draft)
  const notes: Partial<Notes> = Object.fromEntries(NOTES.filter((n) => noteText(now[n]) !== saved[n]).map((n) => [n, noteText(now[n])]))
  return statuses.length || Object.keys(notes).length ? { ...notes, statuses } : null
}

/** A student's own meeting (Absensi saya, SAK-7): its status, or belum diisi, or dibatalkan; never Alpa for a blank one. */
export function myMeetingState(m: { status: Status | null; cancelled: boolean }): { label: string; tone: 'normal' | 'pending' | 'muted' } {
  if (m.cancelled) return { label: 'Dibatalkan', tone: 'muted' }
  if (!m.status) return { label: 'Belum diisi', tone: 'pending' }
  return { label: ATTENDANCE_LABELS[m.status], tone: 'normal' }
}

/** A mata kuliah's absensi in two lines: the counts, then the meetings held and how many are still blank. A record only. */
export function absensiLines(c: Record<Status | 'empty', number>): [string, string] {
  const held = c.hadir + c.izin + c.sakit + c.alpa + c.empty
  const counts = STATUSES.map((s) => `${ATTENDANCE_LABELS[s]} ${c[s]}`).join(' · ')
  return [counts, held === 0 ? 'Belum ada pertemuan' : `${held} pertemuan${c.empty ? ` · ${c.empty} belum diisi` : ''}`]
}
