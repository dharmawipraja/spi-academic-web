import type { components } from '@/lib/api/schema'
import { formatHariTanggal } from '@/lib/schedule'

export type Meeting = components['schemas']['Meeting']

export { formatHariTanggal }

const DAY_MS = 24 * 60 * 60 * 1000
/** A `YYYY-MM-DD` day n days later (or earlier). */
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)

/** The weekday (Senin 1 to Minggu 7) of a `YYYY-MM-DD` day. */
export const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7

/** The room of the weekly jadwal row a meeting came from (its original weekday and start), if that row still exists. */
export function usualRoomOf(m: Pick<Meeting, 'originalDate' | 'originalStartsAt'>, slots: { day: number; startsAt: string; room: string | null }[]): string | null {
  return slots.find((s) => s.day === weekdayOf(m.originalDate) && s.startsAt === m.originalStartsAt)?.room ?? null
}

/** What sets this meeting apart, in the words the Pertemuan list and the Kalender show. */
export function meetingLabels(m: Meeting, usualRoom?: string | null): string[] {
  const out: string[] = []
  if (m.needsCheck) out.push('Perlu dicek')
  // Kept outside the weekly jadwal: added with Tambah pertemuan, or saved with Ubah after its jadwal row went
  else if (m.edited && !m.paired) out.push('Tambahan')
  if (m.cancelledReason) out.push(`Batal · ${m.cancelledReason}`)
  if (m.changes.includes('tanggal')) out.push(`Pengganti dari ${formatHariTanggal(m.originalDate)}${m.makeUpReason ? ` (${m.makeUpReason})` : ''}`)
  if (m.changes.includes('jam')) out.push('Jam diubah')
  if (m.changes.includes('ruang')) out.push(usualRoom ? `Ruang diganti (biasanya ${usualRoom})` : 'Ruang diganti')
  if (m.changes.includes('dosen')) out.push('Dosen pengganti')
  return out
}

/**
 * What Tambah pertemuan opens with, no id yet: the class's dosen, and the hours and room of its first weekly jadwal row, so
 * usually only the date is left to choose.
 */
export function newMeeting(o: { id: string; lecturers: { id: string; name: string }[]; slots: { startsAt: string; endsAt: string; room: string | null; roomId: string | null }[] }): Meeting {
  const s = o.slots[0]
  return {
    id: '', offeringId: o.id, number: null, originalDate: '', originalStartsAt: '', date: '', startsAt: s?.startsAt ?? '', endsAt: s?.endsAt ?? '',
    room: s?.roomId && s.room ? { id: s.roomId, name: s.room } : null, lecturers: o.lecturers.map(({ id, name }) => ({ id, name })),
    edited: false, cancelledReason: null, needsCheck: false, paired: false, makeUpReason: null, changes: [], attendance: null,
  }
}

/** The Senin to Minggu around a day. */
export function weekOf(date: string): { from: string; to: string } {
  const from = addDays(date, 1 - weekdayOf(date))
  return { from, to: addDays(from, 6) }
}

/**
 * A week's meetings as the Kalender places them: each at its date, and a moved one also faded (ghost) at its original
 * date when that falls in the week, so the usual slot says where it went. Ordered by date, then time.
 */
export function weekEntries<M extends Meeting>(meetings: M[], from: string, to: string): { meeting: M; date: string; ghost: boolean }[] {
  const inWeek = (d: string) => d >= from && d <= to
  return meetings
    .flatMap((m) => [
      ...(inWeek(m.date) ? [{ meeting: m, date: m.date, ghost: false }] : []),
      ...(m.originalDate !== m.date && inWeek(m.originalDate) ? [{ meeting: m, date: m.originalDate, ghost: true }] : []),
    ])
    .sort((a, b) => a.date.localeCompare(b.date) || (a.ghost ? a.meeting.originalStartsAt : a.meeting.startsAt).localeCompare(b.ghost ? b.meeting.originalStartsAt : b.meeting.startsAt))
}

/** The Monday the Kalender opens on: the week asked for, else today's week kept within the semester's dates. */
export function startWeek(week: string | undefined, term: { startsOn: string | null; endsOn: string | null } | undefined, today: string): string {
  // A real calendar day only: a hand-typed 2027-13-45 would otherwise break the date arithmetic
  if (week && /^\d{4}-\d{2}-\d{2}$/.test(week) && !Number.isNaN(Date.parse(week)) && new Date(Date.parse(week)).toISOString().slice(0, 10) === week) return weekOf(week).from
  let day = today
  if (term?.startsOn && day < term.startsOn) day = term.startsOn
  if (term?.endsOn && day > term.endsOn) day = term.endsOn
  return weekOf(day).from
}

/** How a meeting's absensi stands: "21/24 diisi", "Belum diisi" when held with none; null for one not held yet. */
export const fillState = (m: Pick<Meeting, 'attendance' | 'cancelledReason'>): string | null =>
  m.cancelledReason ? `Batal · ${m.cancelledReason}` : !m.attendance ? null : m.attendance.filled === 0 ? 'Belum diisi' : `${m.attendance.filled}/${m.attendance.listed} diisi`

type Slot = Pick<Meeting, 'id' | 'offeringId' | 'date' | 'startsAt' | 'endsAt'>
/** Another meeting of the same class, not cancelled, overlapping `at` that day: the API refuses that (MEETING_OVERLAP). */
export const sameClassOverlap = <M extends Slot & Pick<Meeting, 'cancelledReason'>>(others: M[], at: Slot): M | undefined =>
  others.find((m) => m.id !== at.id && m.offeringId === at.offeringId && m.date === at.date && !m.cancelledReason && m.startsAt < at.endsAt && at.startsAt < m.endsAt)

// The API's MEETING_HAS_ATTENDANCE: a meeting with absensi can't be cancelled, deleted or moved after today
export const HAS_ABSENSI = 'Pertemuan ini sudah ada absensinya. Kosongkan absensinya dulu.'
export const hasAbsensi = (m: Pick<Meeting, 'attendance'>): boolean => (m.attendance?.filled ?? 0) > 0

/**
 * Kembalikan ke jadwal moves a meeting back to its own day: only one a weekly jadwal row still pairs with (not one kept as
 * an extra, SAK-49), and one with absensi not to a day after today (the API refuses both).
 */
export const canReset = (m: Pick<Meeting, 'attendance' | 'originalDate' | 'paired'>, today: string): boolean => m.paired && !(hasAbsensi(m) && m.originalDate > today)

/** Why the meeting sheet's date can't be saved: outside the semester, or after today for a meeting with absensi. */
export function meetingDateError(m: Pick<Meeting, 'attendance'>, date: string, term: { startsOn: string | null; endsOn: string | null } | undefined, today: string): string | null {
  if (term?.startsOn && term.endsOn && (date < term.startsOn || date > term.endsOn)) return 'Tanggal harus di dalam tanggal semester'
  return hasAbsensi(m) && date > today ? 'Pertemuan ini sudah ada absensinya, jadi tidak bisa dipindah ke tanggal setelah hari ini.' : null
}

/**
 * Whether a dosen taught a meeting as dosen pengganti: its dosen were set by hand (edited) on a class whose dosen list
 * doesn't hold them. An unedited meeting carries the class's dosen as they stood, so a dosen taken off the class since
 * taught it as the class's own dosen (SAK-107).
 */
export const asPengganti = (m: { edited: boolean }, onClassList: boolean) => m.edited && !onClassList
