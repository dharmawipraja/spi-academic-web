import { z } from 'zod'
import { currentYearWita, todayWita } from './format'
import { LEVELS, MANUAL_STATUSES, type Level } from './labels'

// Next year down to 2000, for the Tahun masuk select
export const INTAKE_YEARS = Array.from({ length: currentYearWita() + 1 - 2000 + 1 }, (_, i) => currentYearWita() + 1 - i)
export const NO_COHORT = 'none'

// Digits with dotted thousands, a leading Rp and spaces allowed, as people type money; blank means 0. NaN when invalid.
export const parseAmount = (s: string): number => {
  if (s.trim() === '') return 0
  const t = s.trim().replace(/^rp\.?/i, '').replace(/\s/g, '')
  return /^\d+(\.\d{3})*$|^\d+$/.test(t) ? Number(t.replaceAll('.', '')) : Number.NaN
}

// Keeps only the entries whose value differs from the original, so a stale save can't overwrite a colleague's change.
export function changedFields<T extends Record<string, unknown>>(original: T, next: T): Partial<T> {
  const out: Partial<T> = {}
  for (const k of Object.keys(next) as (keyof T)[]) if (next[k] !== original[k]) out[k] = next[k]
  return out
}

// What a student save sends: only what changed. A status change always carries its Sejak and its alasan, even when they
// equal the old ones: the API reads a missing Sejak as "today" and a missing alasan as "none given".
export function studentPatch<T extends { status: unknown; statusSince?: unknown; statusReason?: unknown }>(original: T, next: T): Partial<T> {
  const out = changedFields(original, next)
  if ('status' in out) Object.assign(out, { statusSince: next.statusSince, statusReason: next.statusReason })
  return out
}

const required = z.string().min(1, 'Wajib dipilih')
const amount = z.string().refine((s) => !Number.isNaN(parseAmount(s)), 'Isi angka, contoh 20.000.000')
const payment = { totalFee: amount, paidAmount: amount }
const blank = (s: string) => s.trim() === ''
// The same rules as the API's: a blank Total bayar is belum diisi, so nothing can be paid yet, and no more paid than the total.
// The comparison is skipped while either isn't a number (NaN never compares greater).
const withinTotal = (v: { totalFee: string; paidAmount: string }, ctx: z.RefinementCtx) => {
  const message = blank(v.totalFee)
    ? (blank(v.paidAmount) ? undefined : 'Isi Total bayar dulu')
    : parseAmount(v.paidAmount) > parseAmount(v.totalFee) ? 'Sudah dibayar tidak boleh lebih dari Total bayar' : undefined
  if (message) ctx.addIssue({ code: 'custom', path: ['paidAmount'], message })
}

// Sisa bayar as the form stands, for the hint under the fields; NaN while the total is blank or either amount isn't a number
export const remaining = (totalFee: string, paidAmount: string): number => (blank(totalFee) ? Number.NaN : parseAmount(totalFee) - parseAmount(paidAmount))

// What the form sends: a blank Total bayar is null (belum diisi) and takes Sudah dibayar with it; a blank Sudah dibayar is 0
export const toPayment = (totalFee: string, paidAmount: string): { totalFee: number | null; paidAmount: number | null } =>
  blank(totalFee) ? { totalFee: null, paidAmount: null } : { totalFee: parseAmount(totalFee), paidAmount: parseAmount(paidAmount) }

// Required, as No HP is (the owner, 2026-11-15); Kelas may stay empty for now
const angkatan = z.string().trim().min(1, 'Angkatan wajib diisi').regex(/^([1-9]\d{0,2})?$/, 'Angkatan harus angka 1-999, contoh 25')

// The API's rule, step for step (academic-api lib/fields.ts Phone): spaces, dashes, dots and brackets are dropped, and
// 8... and 62... are read as 0... and +62..., as spreadsheets and people write them
export const phoneOk = (raw: string): boolean => {
  const v = raw.replace(/[\s\-.()]/g, '')
  return /^(\+62|0)\d{8,13}$/.test(v.startsWith('8') ? `0${v}` : v.startsWith('62') ? `+${v}` : v)
}

const studentFields = z.object({
  // The API upper-cases the NIM too, so lower-case input is fine.
  nim: z.string().trim().min(1, { error: 'NIM wajib diisi', abort: true }).toUpperCase().regex(/^[A-Z0-9][A-Z0-9./-]{2,19}$/, 'NIM 3-20 karakter: huruf, angka, titik, garis miring atau tanda hubung'),
  // May stay blank: Staf Akademik fills it in when the data is at hand
  nik: z.string().trim().regex(/^(\d{16})?$/, 'NIK harus 16 angka'),
  angkatan,
  name: z.string().trim().min(1, 'Nama lengkap wajib diisi'),
  gender: required.pipe(z.enum(['l', 'p'])),
  status: z.enum(MANUAL_STATUSES),
  // Blank Sejak: today on a status change, otherwise left as it is. The API asks for the reason when Cuti or Keluar begins.
  // Its range is checked with the status below (sinceRule)
  statusSince: z.string(),
  statusReason: z.string().trim().max(300, 'Alasan maksimal 300 karakter'),
  intakeYear: z.string().min(1, 'Wajib dipilih'),
  level: required.pipe(z.enum(LEVELS)),
  // 'baru' or the program the student came from
  cameFromLevel: z.string().default('baru'),
  jurusanId: z.string().min(1, 'Wajib dipilih'),
  ...payment,
  email: z.union([z.literal(''), z.email('Email tidak valid')]),
  phone: z.string().trim().min(1, 'No HP wajib diisi').refine((v) => v === '' || phoneOk(v), 'Nomor HP tidak valid'),
  cohortId: z.string(),
  ojtPartnerId: z.string(),
  supervisorId: z.string(),
})

// The date a status was saved with, for an edit
export type KeptStatus = { status: string; statusSince: string }
// Sejak is today or earlier (a later day would change the status today anyway) and from 2000 on (a year like 0202 is a
// typo), as the API checks. Older releases took any date, and a save that keeps the status and its Sejak doesn't send
// them, so a stored date is only checked once one of the two changes.
const sinceRule = (kept?: KeptStatus) => (v: { status: string; statusSince: string }, ctx: z.RefinementCtx) => {
  if (v.statusSince === '' || (kept && v.status === kept.status && v.statusSince === kept.statusSince)) return
  const message = v.statusSince < '2000-01-01' ? 'Tanggal Sejak paling awal 1 Januari 2000; periksa tahunnya' : v.statusSince > todayWita() ? 'Tanggal Sejak tidak boleh melewati hari ini' : undefined
  if (message) ctx.addIssue({ code: 'custom', path: ['statusSince'], message })
}

// One small form per card on the student record, and one for Tambah
export const dataDiriSchema = studentFields.pick({ name: true, nim: true, nik: true, gender: true, phone: true, email: true })
export const programSchema = studentFields.pick({ intakeYear: true, angkatan: true, jurusanId: true, level: true, cohortId: true, cameFromLevel: true })
export const magangSchema = studentFields.pick({ ojtPartnerId: true, supervisorId: true })
export const paymentSchema = studentFields.pick({ totalFee: true, paidAmount: true }).superRefine(withinTotal)
export const statusSchemaFor = (kept?: KeptStatus) => studentFields.pick({ status: true, statusSince: true, statusReason: true }).superRefine(sinceRule(kept))
export const newStudentSchema = studentFields.omit({ status: true, statusSince: true, statusReason: true, ojtPartnerId: true, supervisorId: true }).superRefine(withinTotal)
export type DataDiriInput = z.input<typeof dataDiriSchema>
export type DataDiriValues = z.output<typeof dataDiriSchema>
export type ProgramInput = z.input<typeof programSchema>
export type ProgramValues = z.output<typeof programSchema>
export type MagangInput = z.input<typeof magangSchema>
export type MagangValues = z.output<typeof magangSchema>
export type PaymentInput = z.input<typeof paymentSchema>
export type PaymentValues = z.output<typeof paymentSchema>
export type StatusInput = z.input<ReturnType<typeof statusSchemaFor>>
export type StatusValues = z.output<ReturnType<typeof statusSchemaFor>>

// What the status dialog sends: only what changed. Cuti and Keluar keep their reason, the other statuses have none; a blank
// Sejak or alasan is left out, so clearing one on an unchanged status changes nothing.
export function statusBody(original: StatusInput, next: StatusInput): Partial<StatusValues> {
  const api = (v: StatusInput) => ({
    status: v.status,
    statusSince: v.statusSince || undefined,
    statusReason: (v.status === 'cuti' || v.status === 'keluar') && v.statusReason.trim() ? v.statusReason.trim() : undefined,
  })
  return Object.fromEntries(Object.entries(studentPatch(api(original), api(next))).filter(([, v]) => v !== undefined))
}
export type NewStudentInput = z.input<typeof newStudentSchema>
export type NewStudentValues = z.output<typeof newStudentSchema>

// The field an API refusal belongs under: the first candidate the card that sent the request has. Anything else is left
// to the card's error line.
const ERROR_FIELDS: Record<string, string[]> = {
  NIM_TAKEN: ['nim'],
  NIK_TAKEN: ['nik'],
  EMAIL_TAKEN: ['email'],
  PROGRAM_HAS_CLASSES: ['level'],
  PROGRAM_LOCKED: ['level'],
  CAME_FROM_NOT_LOWER: ['cameFromLevel'],
  CAME_FROM_CONTINUED: ['cameFromLevel'],
  COHORT_MISMATCH: ['cohortId'],
  NO_ACTIVE_TERM: ['cohortId'],
  SAME_PROGRAM: ['level', 'status'],
  PLACEMENT_REQUIRED: ['status', 'ojtPartnerId'],
  STATUS_REASON_REQUIRED: ['statusReason'],
  PARTNER_NOT_FOUND: ['ojtPartnerId'],
  NOT_A_LECTURER: ['supervisorId'],
  PAID_OVER_TOTAL: ['paidAmount'],
  TOTAL_FEE_MISSING: ['paidAmount'],
}
export function errorField(e: { code: string; details?: unknown }, fields: readonly string[]): string | undefined {
  if (e.code === 'VALIDATION_ERROR') {
    const first = Array.isArray(e.details) ? (e.details[0] as { path?: unknown[] } | undefined)?.path?.[0] : undefined
    return typeof first === 'string' && fields.includes(first) ? first : undefined
  }
  return ERROR_FIELDS[e.code]?.find((f) => fields.includes(f))
}

// Training needs a tempat OJT and a pembimbing (the API's PLACEMENT_REQUIRED), unless it is already the status
export const statusOptions = (s: { status: string; ojtPartner: unknown; supervisor: unknown }) =>
  MANUAL_STATUSES.filter((x) => x !== 'training' || s.status === 'training' || (s.ojtPartner && s.supervisor))

// Lanjut program: only what the next program needs; the person, NIM and NIK carry over
export const continueFormSchema = z.object({
  level: required.pipe(z.enum(LEVELS)),
  jurusanId: z.string().min(1, 'Wajib dipilih'),
  intakeYear: z.string().min(1, 'Wajib dipilih'),
  angkatan,
  cohortId: z.string(),
  totalFee: amount,
})
export type ContinueFormInput = z.input<typeof continueFormSchema>
export type ContinueFormValues = z.output<typeof continueFormSchema>

// What the note under Kelas and the save toast say about the student's kelas kuliah. The API moves them only for an
// In house student going to another kelas; anyone else, or a student left with no kelas, leaves the old kelas's
// classes and joins none. `status` is the one the save keeps (a Lulus student stays Lulus); `cleared` means a tahun
// masuk, jurusan or program change emptied the kelas.
export function kelasMove(m: { from: string | null; to: string | null; toName?: string; status: string; cleared: boolean }): { note: string; toast: string } | null {
  if (m.from === m.to) return null
  const leave = m.from ? 'Ia keluar dari kelas kuliah kelas lamanya' : ''
  if (!m.to) {
    return { note: [m.cleared ? 'Kelas dikosongkan karena tahun masuk, jurusan atau program berubah.' : '', `${leave} dan tidak masuk kelas kuliah lain.`].filter(Boolean).join(' '), toast: 'ia keluar dari kelas kuliah kelas lamanya' }
  }
  if (m.status === 'in_house') {
    return m.from
      ? { note: `Kelas kuliahnya ikut pindah ke kelas ${m.toName}.`, toast: `kelas kuliahnya ikut pindah ke ${m.toName}` }
      : { note: `Ia masuk kelas kuliah kelas ${m.toName}.`, toast: `ia masuk kelas kuliah ${m.toName}` }
  }
  const only = `Kelas kuliah kelas ${m.toName} hanya diikuti mahasiswa In house.`
  return m.from ? { note: `${leave}. ${only}`, toast: 'ia keluar dari kelas kuliah kelas lamanya' } : { note: only, toast: '' }
}

// Asal options: the programs below the chosen one
export const levelsBelow = (level: Level): Level[] => LEVELS.slice(0, LEVELS.indexOf(level))
export const NO_ORIGIN = 'baru'
export const levelsAbove = (level: Level): Level[] => LEVELS.slice(LEVELS.indexOf(level) + 1)

type Entry = { status: string; level: Level; hasLaterProgram: boolean; origin: { kind: string }; ojtPartner: unknown; supervisor: unknown; graduation: unknown }
// Lanjut program: from In house, Cuti or Lulus, on the newest program entry, with a higher program to go to
export const canContinue = (s: Entry): boolean => ['in_house', 'cuti', 'lulus'].includes(s.status) && !s.hasLaterProgram && levelsAbove(s.level).length > 0
// Batalkan lanjut program: only a continued entry nobody has worked on yet (the API refuses the rest with CONTINUE_IN_USE)
export const canCancelContinue = (s: Entry): boolean =>
  s.origin.kind === 'lanjut' && s.status === 'in_house' && !s.hasLaterProgram && !s.ojtPartner && !s.supervisor && !s.graduation
