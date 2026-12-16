const wita = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'medium', timeStyle: 'short' })

export const formatWita = (iso: string): string => wita.format(new Date(iso))

const witaDate = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'medium' })

export const formatTanggalWita = (iso: string): string => witaDate.format(new Date(iso))

/** A WITA calendar date (YYYY-MM-DD) as people read it */
export const formatTanggal = (date: string): string => formatTanggalWita(`${date}T00:00:00+08:00`)

export const currentYearWita = (now = new Date()): number =>
  Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Makassar', year: 'numeric' }).format(now))

/** Today as a WITA calendar date (YYYY-MM-DD); the en-CA format is ISO-shaped */
export const todayWita = (now = new Date()): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(now)

// The earliest day for a date of the school's records (Sejak, magang, semester, laporan); an earlier year is a typo like
// 0202. A birth date has its own floor
export const MIN_DAY = '2000-01-01'

/**
 * Why a day typed for something that already happened is refused, or undefined: from 1 Januari 2000 on (a year like 0202
 * is a typo) and not after today WITA, as the API checks. `label` names the day; an empty day is the caller's to require.
 */
export function pastDayError(day: string, label: string, today = todayWita()): string | undefined {
  if (!day) return undefined
  if (day < MIN_DAY) return `${label} paling awal 1 Januari 2000; periksa tahunnya`
  if (day > today) return `${label} tidak boleh melewati hari ini`
}

// hourCycle h23 states the 00-23 clock; hour12: false leaves the cycle to the locale
const witaClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Makassar', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** An instant as the WITA clock shows it, HH:MM. */
export const formatJamWita = (iso: string): string => witaClock.format(new Date(iso))

/** The WITA clock now, as HH:MM. */
export const nowWitaTime = (now = new Date()): string => witaClock.format(now)

export const formatRupiah = (n: number): string => 'Rp ' + new Intl.NumberFormat('id-ID').format(n)
// A share as a whole percent; with nothing to divide there is no answer, shown as a dash
export const formatPercent = (part: number, whole: number): string => (whole ? `${Math.round((part / whole) * 100)}%` : '–')
