import type { components } from '@/lib/api/schema'
import { formatTanggal, todayWita } from '@/lib/format'

export type MagangTarget = components['schemas']['MagangStartBody']['target']
export type StudentHistory = components['schemas']['StudentHistory']
export type MagangBulkResult = components['schemas']['MagangBulkResult']

// The Magang page's lists, in tab order; no `list` in the URL means Sedang magang
export const MAGANG_LISTS = [
  { key: 'belum', label: 'Belum magang' },
  { key: 'sedang', label: 'Sedang magang' },
  { key: 'menunggu_laporan', label: 'Menunggu laporan' },
] as const
export type MagangList = (typeof MAGANG_LISTS)[number]['key']

// Why a bulk magang action left a student out, after "NIM · Nama: "
export const MAGANG_SKIP_TEXT: Record<string, string> = {
  BUKAN_IN_HOUSE: 'bukan In house',
  TIDAK_SEDANG_MAGANG: 'tidak sedang magang',
  TANGGAL_PINDAH: 'tanggal pindah harus setelah mulai di tempat sekarang',
  TEMPAT_SAMA: 'sudah di tempat itu',
  TANGGAL_SELESAI: 'tanggal selesai sebelum mulai magang',
  LANGKAH_BERUBAH: 'data magangnya sudah berubah',
}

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

/** A Mulai, Selesai or Pindah date: filled, from 2000 on (and from `min` when given), and not after today WITA, as the API checks. */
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

/** The Mahasiswa list's Magang cell: the place under way, "Selesai · place" for a magang that ended Selesai, else null. */
export function magangColumn(status: string, magang: { endedAs: 'selesai' | 'berhenti' | null }, partnerName?: string | null): string | null {
  if (status === 'training') return partnerName ?? null
  // A Berhenti magang doesn't count as done (spec §4)
  return magang.endedAs === 'selesai' && partnerName ? `Selesai · ${partnerName}` : null
}
