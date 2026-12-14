import type { components } from '@/lib/api/schema'
import { formatTanggal, todayWita } from './format'
import { addDays, formatHariTanggal } from './meetings'
import { jamRange } from './schedule'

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

export type AheadDay = { items: AheadMeeting[]; moved: AheadMeeting[] }

/**
 * GET /api/me/meetings-ahead by day: today, whether one of its meetings is held, then every later day the answer has, up to
 * and including the next class day (the one with a meeting held), whether or not today has a class (SAK-77, owner
 * 2026-12-13). Each day carries the meetings moved off it, as Jadwal still names that day.
 */
export function aheadDays(data: { items: AheadMeeting[]; movedAway: AheadMeeting[] }, today: string): {
  today: AheadDay & { held: boolean }
  later: (AheadDay & { date: string; next: boolean })[]
} {
  const on = (d: string): AheadDay => ({ items: data.items.filter((m) => m.date === d), moved: data.movedAway.filter((m) => m.originalDate === d) })
  const dates = [...new Set([...data.items.map((m) => m.date), ...data.movedAway.map((m) => m.originalDate)])].filter((d) => d > today).sort()
  const next = dates.find((d) => data.items.some((m) => m.date === d && m.cancelledReason === null))
  const todays = on(today)
  return {
    today: { ...todays, held: todays.items.some((m) => m.cancelledReason === null) },
    later: dates.map((date) => ({ date, ...on(date), next: date === next })),
  }
}

/** Where a meeting moved off a day went (SAK-77) */
export const movedLabel = (m: AheadMeeting) => `Dipindah ke ${formatHariTanggal(m.date)}, ${jamRange(m.startsAt, m.endsAt)}`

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

export type MyMagangItem = components['schemas']['MyMagang']['items'][number]

/**
 * The Magang card on Beranda (SAK-109, owner 2026-12-13), from GET /api/me/magang: Sedang magang (where, since when) or
 * back and waiting for the laporan akhir, the dosen pembimbing, and what comes next. Read only.
 */
export function magangCard(m: MyMagangItem): { title: string; lines: string[]; next: string } {
  const pembimbing = `Dosen pembimbing: ${m.supervisor}`
  if (m.state === 'menunggu_laporan')
    return {
      title: 'Magang selesai',
      lines: [m.endedOn ? `Kembali dari ${m.place} pada ${formatTanggal(m.endedOn)}` : `Kembali dari ${m.place}`, pembimbing],
      next: 'Berikutnya: laporan akhir. Bagian Akademik belum menerimanya.',
    }
  // After Pindah tempat the place has its own day; the first one's is when magang began
  const since = !m.placeSince ? null
    : m.startedOn && m.startedOn !== m.placeSince ? `Di sini sejak ${formatTanggal(m.placeSince)}, mulai magang ${formatTanggal(m.startedOn)}`
    : `Sejak ${formatTanggal(m.placeSince)}`
  return { title: `Sedang magang di ${m.place}`, lines: [...(since ? [since] : []), pembimbing], next: 'Berikutnya: laporan akhir, setelah magang selesai.' }
}
