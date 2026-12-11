import type { components } from '@/lib/api/schema'

export type WeekMeeting = components['schemas']['WeekMeeting']

/** A day's meetings, cancelled ones too, by start time. */
export const meetingsOn = (items: WeekMeeting[], day: string): WeekMeeting[] =>
  items.filter((m) => m.date === day).sort((a, b) => a.startsAt.localeCompare(b.startsAt))

/**
 * Held meetings whose absensi isn't complete, newest first (the one a dosen still remembers). Today's counts once it has
 * started, as the API lets absensi be filled (MEETING_NOT_HELD before).
 */
export const absensiToFill = (items: WeekMeeting[], today: string, now: string): WeekMeeting[] =>
  items
    .filter((m) => m.attendance && m.attendance.listed > 0 && m.attendance.filled < m.attendance.listed && (m.date < today || m.startsAt <= now))
    .sort((a, b) => b.date.localeCompare(a.date) || b.startsAt.localeCompare(a.startsAt))

/** Classes of a closed semester whose nilai isn't complete: only 14 days are left to fill them (R5). */
export const nilaiToFinish = <O extends { termClosed: boolean; nilaiComplete: number; nilaiTotal: number }>(items: O[]): O[] =>
  items.filter((o) => o.termClosed && o.nilaiComplete < o.nilaiTotal)
