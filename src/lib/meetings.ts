import type { components } from '@/lib/api/schema'
import { DAY_LABELS } from '@/lib/schedule'

export type Meeting = components['schemas']['Meeting']

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

/** A `YYYY-MM-DD` day as staff say it: "Senin 15 Mar". */
export function formatHariTanggal(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  return `${DAY_LABELS[d.getUTCDay() || 7]} ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]}`
}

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
  if (m.cancelledReason) out.push(`Batal · ${m.cancelledReason}`)
  if (m.changes.includes('tanggal')) out.push(`Pengganti dari ${formatHariTanggal(m.originalDate)}`)
  if (m.changes.includes('jam')) out.push('Jam diubah')
  if (m.changes.includes('ruang')) out.push(usualRoom ? `Ruang diganti (biasanya ${usualRoom})` : 'Ruang diganti')
  if (m.changes.includes('dosen')) out.push('Dosen pengganti')
  return out
}
