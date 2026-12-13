import type { components } from '@/lib/api/schema'
import { todayWita } from './format'
import { addDays, formatHariTanggal } from './meetings'

export type MyNilai = components['schemas']['MyNilai']
export type MyAbsensi = components['schemas']['MyAbsensi']
export type AheadMeeting = components['schemas']['MyMeetingsAhead']['items'][number]

/** How long a nilai counts as new: the 14 days up to today, in WITA (SAK-8) */
export const NEW_DAYS = 14

/**
 * Nilai baru (SAK-8): a mata kuliah's final, or an exam's average, that is complete and was last saved within NEW_DAYS up
 * to today (WITA), newest first. The nilai is the Nilai page's own (GET /api/me/nilai-saya); a later correction is new again.
 */
export function newNilai(nilai: MyNilai, today: string): { key: string; label: string; final: number; scoredAt: string }[] {
  const since = addDays(today, -(NEW_DAYS - 1))
  const all = [
    ...nilai.terms.flatMap((t) => t.courses.map((c) => ({ key: c.enrollmentId, label: `${c.code} ${c.name}`, final: c.final, scoredAt: c.scoredAt }))),
    ...nilai.exams.flatMap((e) => [
      e.ujianLaporan && { key: `${e.level}-ul`, label: 'Ujian laporan magang', ...e.ujianLaporan },
      e.tugasAkhir && { key: `${e.level}-ta`, label: 'Tugas akhir', ...e.tugasAkhir },
    ].filter((x) => !!x)),
  ]
  return all
    .filter((n): n is typeof n & { final: number; scoredAt: string } => n.final !== null && n.scoredAt !== null && todayWita(new Date(n.scoredAt)) >= since)
    .sort((a, b) => b.scoredAt.localeCompare(a.scoredAt))
}

/** The meetings marked Alpa in the semester the Absensi page shows (GET /api/me/absensi), newest first (SAK-8) */
export function alpaMeetings(absensi: MyAbsensi) {
  return absensi.items
    .flatMap((i) => i.meetings.filter((m) => m.status === 'alpa').map((meeting) => ({ offeringId: i.offeringId, course: i.course, meeting })))
    .sort((a, b) => b.meeting.date.localeCompare(a.meeting.date) || b.meeting.startsAt.localeCompare(a.meeting.startsAt))
}

/**
 * Today's meetings (cancelled ones too), whether one of them is held, and the next class day's, as GET
 * /api/me/meetings-ahead sends them (only those two days). With none held today the next class day is what matters.
 */
export function splitAhead(items: AheadMeeting[], today: string): { today: AheadMeeting[]; held: boolean; next: { date: string; items: AheadMeeting[] } | null } {
  const todays = items.filter((m) => m.date === today)
  const later = items.filter((m) => m.date > today)
  return { today: todays, held: todays.some((m) => m.cancelledReason === null), next: later.length ? { date: later[0].date, items: later } : null }
}

/** What sets a meeting apart for the student, in the Pertemuan list's words */
export function aheadLabels(m: AheadMeeting): string[] {
  const out: string[] = []
  if (m.cancelledReason) out.push(`Dibatalkan · ${m.cancelledReason}`)
  if (m.changes.includes('tanggal')) out.push(`Pengganti dari ${formatHariTanggal(m.originalDate)}${m.makeUpReason ? ` (${m.makeUpReason})` : ''}`)
  if (m.changes.includes('jam')) out.push('Jam diubah')
  if (m.changes.includes('ruang')) out.push('Ruang diganti')
  if (m.changes.includes('dosen')) out.push('Dosen pengganti')
  return out
}
