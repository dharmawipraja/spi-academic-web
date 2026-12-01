import { z } from 'zod'
import type { components } from '@/lib/api/schema'
import { formatTanggal, todayWita } from '@/lib/format'
import { MAGANG_LIST_LABELS, MAGANG_STATES } from '@/lib/labels'

export type MagangTarget = components['schemas']['MagangStartBody']['target']
export type StudentHistory = components['schemas']['StudentHistory']
export type MagangBulkResult = components['schemas']['MagangBulkResult']
// Luluskan's answer also says when the kasir data was read
export type LuluskanResult = components['schemas']['LuluskanResult']

// The Magang page's lists, in tab order; no `list` in the URL means Sedang magang
export const MAGANG_LISTS = MAGANG_STATES.map((key) => ({ key, label: MAGANG_LIST_LABELS[key] }))
export type MagangList = (typeof MAGANG_STATES)[number]

const parts = (d: string) => d.split('-').map(Number)

/** How long since a WITA day: "< 1 mgg", "3 mgg", then whole calendar months ("8 bln"); a dash when unknown. */
export function lamaText(startedOn: string | null, today: string = todayWita()): string {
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

// The pass mark of every nilai: more than 0, as the API (magang/nilai.ts passed)
export const PASS_RULE_TEXT = 'lebih dari 0'
export const nilaiPassed = (score: number | null): boolean => score !== null && score > 0
/** A nilai as staff read it: "82", "54,5"; a dash when not entered */
export const nilaiText = (score: number | null): string => (score === null ? '–' : score.toLocaleString('id-ID', { maximumFractionDigits: 2 }))

/** A typed nilai box (staff's Isi nilai and the dosen's own): empty is no nilai; a comma is read as the decimal point ("54,5"). */
export const nilaiField = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : Number(v.replace(',', '.'))))
  .refine((v) => v === null || Number.isFinite(v), 'Isi dengan angka')
  .refine((v) => v === null || (v >= 0 && v <= 100), 'Nilai 0 sampai 100')
  .refine((v) => v === null || Math.abs(v * 100 - Math.round(v * 100)) < 1e-9, 'Paling banyak dua angka di belakang koma')
/** A saved nilai as its box starts. */
export const nilaiInputText = (v: number | null) => (v === null ? '' : nilaiText(v))

/** The Mahasiswa list's Magang cell: the place under way, "Laporan diterima" once the laporan is in ("Tugas akhir" while D3 waits for it), "Kembali · place" for a magang that ended Kembali, else null. */
export function magangColumn(status: string, magang: { endedAs: 'kembali' | 'berhenti' | null; state?: string | null }, partnerName?: string | null): string | null {
  if (status === 'training') return partnerName ?? null
  if (magang.state === 'menunggu_lunas') return 'Laporan diterima'
  if (magang.state === 'tugas_akhir') return 'Tugas akhir'
  // A Berhenti magang doesn't count as done (spec §4)
  return magang.endedAs === 'kembali' && partnerName ? `Kembali · ${partnerName}` : null
}

/** A confirm's names: the first five, then how many more. `total` counts ticked students whose names are not known here. */
export function namesLine(names: string[], total = names.length): string {
  const shown = names.slice(0, 5).join(', ')
  return total > Math.min(names.length, 5) ? `${shown} +${total - Math.min(names.length, 5)} lainnya` : shown
}

/** "Data kasir 14.05": the WITA time kasir was last read, or nothing when it never was. */
export function kasirText(syncedAt: string | null | undefined): string {
  if (!syncedAt) return ''
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Makassar', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(syncedAt))
  return `Data kasir ${time.replace(':', '.')}`
}

/** The filters kept when the Magang page changes list: Dosen pembimbing means a running magang and "Lebih dari 6 bulan" is about one, so both belong to Sedang magang alone (R21); Nilai is about a student back from magang, so it belongs to the two lists after Kembali. The other lists would match nothing. */
export const NILAI_LISTS: readonly MagangList[] = ['menunggu_laporan', 'menunggu_lunas']
export function searchForList<S extends { supervisor?: unknown; lama6?: unknown; nilai?: unknown }>(s: S, list: MagangList): S {
  const { supervisor, lama6, nilai, ...rest } = s
  return { ...rest, ...(list === 'sedang' ? { supervisor, lama6 } : {}), ...(NILAI_LISTS.includes(list) ? { nilai } : {}) } as S
}
