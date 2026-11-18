import type { components } from '@/lib/api/schema'
import { formatTanggal, todayWita } from '@/lib/format'
import { MAGANG_LIST_LABELS, MAGANG_STATES } from '@/lib/labels'

export type MagangTarget = components['schemas']['MagangStartBody']['target']
export type StudentHistory = components['schemas']['StudentHistory']
export type MagangBulkResult = components['schemas']['MagangBulkResult']

// The Magang page's lists, in tab order; no `list` in the URL means Sedang magang
export const MAGANG_LISTS = MAGANG_STATES.map((key) => ({ key, label: MAGANG_LIST_LABELS[key] }))
export type MagangList = (typeof MAGANG_STATES)[number]

const parts = (d: string) => d.split('-').map(Number)

/** How long since a WITA day: "< 1 mgg", "3 mgg", then whole calendar months ("8 bln"); a dash when unknown. */
export function lamaText(startedOn: string | null, today = todayWita()): string {
  if (!startedOn) return '–'
  const [sy, sm, sd] = parts(startedOn)
  const [ty, tm, td] = parts(today)
  const months = (ty - sy) * 12 + (tm - sm) - (td < sd ? 1 : 0)
  if (months >= 1) return `${months} bln`
  const days = (Date.UTC(ty, tm - 1, td) - Date.UTC(sy, sm - 1, sd)) / 86_400_000
  return days < 7 ? '< 1 mgg' : `${Math.floor(days / 7)} mgg`
}

/** A Mulai, Kembali or Pindah date: filled, from 2000 on (and from `min` when given), and not after today WITA, as the API checks. */
export function dateError(date: string, today = todayWita(), min?: string): string | undefined {
  if (!date) return 'Isi tanggalnya.'
  if (date < '2000-01-01') return 'Tanggal paling awal 1 Januari 2000; periksa tahunnya.'
  if (date > today) return 'Tanggal tidak boleh melewati hari ini.'
  if (min && date < min) return `Tanggal paling awal ${formatTanggal(min)}.`
}

/** The first day Pindah tempat takes: the day after the current place began (Mulai for the first); none when unknown. */
export function moveMinDate(placeSince: string | null): string | undefined {
  if (!placeSince) return undefined
  const [y, m, d] = parts(placeSince)
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

/** The Mahasiswa list's Magang cell: the place under way, "Kembali · place" for a magang that ended Kembali, else null. */
export function magangColumn(status: string, magang: { endedAs: 'kembali' | 'berhenti' | null }, partnerName?: string | null): string | null {
  if (status === 'training') return partnerName ?? null
  // A Berhenti magang doesn't count as done (spec §4)
  return magang.endedAs === 'kembali' && partnerName ? `Kembali · ${partnerName}` : null
}
