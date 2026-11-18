import type { components } from '@/lib/api/schema'
import { formatTanggal } from '@/lib/format'

export type Candidate = components['schemas']['GraduationCandidate']
export type Round = components['schemas']['RoundSummary']
export type MyGraduation = NonNullable<components['schemas']['MyGraduation']>

// en-CA formats as YYYY-MM-DD, so the WITA calendar date compares as text against the API's date
const witaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' })

/** Past Pendaftaran tutup, a WITA calendar date: the same rule as the API's */
export const isPastDeadline = (registrationClosesOn: string, now = new Date()): boolean => witaDay.format(now) > registrationClosesOn

/** A round can only be closed once its ceremony has taken place (the API holds the same rule) */
export const ceremonyPassed = (ceremonyAt: string | null, now = new Date()): boolean => !!ceremonyAt && new Date(ceremonyAt).getTime() <= now.getTime()

// A datetime-local input holds WITA wall time (YYYY-MM-DDTHH:mm); the API stores an instant
const witaParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const toWitaInput = (iso: string | null): string => {
  if (!iso) return ''
  const p = Object.fromEntries(witaParts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}
export const fromWitaInput = (v: string): string | null => (v ? `${v}:00+08:00` : null)

/** A WITA calendar date (Pendaftaran tutup) as people read it */
export const deadlineText = formatTanggal
