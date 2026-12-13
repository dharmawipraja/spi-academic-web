import { z } from 'zod'
import { currentYearWita, todayWita } from './format'
import { INTAKE_WAVES, LEVELS, MANUAL_STATUSES, STUDENT_STATUS_LABELS, type Level } from './labels'

// Next year down to 2000, for the Tahun masuk select
export const INTAKE_YEARS = Array.from({ length: currentYearWita() + 1 - 2000 + 1 }, (_, i) => currentYearWita() + 1 - i)
export const NO_COHORT = 'none'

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
  // Both are required, as the API requires them; the date is a day from 1950 to today
  birthPlace: z.string().trim().min(1, 'Tempat lahir wajib diisi').max(100, 'Tempat lahir maksimal 100 karakter'),
  birthDate: z
    .string()
    .min(1, { error: 'Tanggal lahir wajib diisi', abort: true })
    .refine((d) => d >= '1950-01-01', 'Tanggal lahir paling awal 1 Januari 1950')
    .refine((d) => d <= todayWita(), 'Tanggal lahir tidak boleh melewati hari ini'),
  status: z.enum(MANUAL_STATUSES),
  // Blank Sejak: today on a status change, otherwise left as it is. The API asks for the reason when Cuti or Keluar begins.
  // Its range is checked with the status below (sinceRule)
  statusSince: z.string(),
  statusReason: z.string().trim().max(300, 'Alasan maksimal 300 karakter'),
  intakeYear: z.string().min(1, 'Wajib dipilih'),
  intakeWave: z.enum(INTAKE_WAVES).default('reguler'),
  level: required.pipe(z.enum(LEVELS)),
  // 'baru' or the program the student came from
  cameFromLevel: z.string().default('baru'),
  jurusanId: z.string().min(1, 'Wajib dipilih'),
  email: z.union([z.literal(''), z.email('Email tidak valid')]),
  // Alamat is optional for now (SAK-63); the API stores a blank one as none
  address: z.string().trim().max(500, 'Alamat paling panjang 500 karakter').default(''),
  phone: z.string().trim().min(1, 'No HP wajib diisi').refine((v) => v === '' || phoneOk(v), 'Nomor HP tidak valid'),
  // Kontak darurat (SAK-10): optional, the three together or none (kontakDaruratRule); the API stores blank as none
  emergencyName: z.string().trim().max(200, 'Nama paling panjang 200 karakter').default(''),
  emergencyRelation: z.string().trim().max(50, 'Hubungan paling panjang 50 karakter').default(''),
  emergencyPhone: z.string().trim().refine((v) => v === '' || phoneOk(v), 'Nomor HP tidak valid').default(''),
  cohortId: z.string(),
})

// Kontak darurat is a name, how they are related and a No HP, or none of them, as the API checks (KONTAK_DARURAT_TIDAK_LENGKAP)
const kontakDaruratRule = (v: { emergencyName?: string; emergencyRelation?: string; emergencyPhone?: string }, ctx: z.RefinementCtx) => {
  const parts = [['emergencyName', 'Isi namanya'], ['emergencyRelation', 'Isi hubungannya'], ['emergencyPhone', 'Isi No HP-nya']] as const
  if (parts.every(([k]) => !v[k]?.trim())) return
  for (const [k, ask] of parts) if (!v[k]?.trim()) ctx.addIssue({ code: 'custom', path: [k], message: `${ask}, atau kosongkan kontak darurat` })
}

// Sejak is today or earlier (a later day would change the status today anyway) and from 2000 on (a year like 0202 is a
// typo), as the API checks.
const sinceRule = (v: { status: string; statusSince: string }, ctx: z.RefinementCtx) => {
  if (v.statusSince === '') return
  const message = v.statusSince < '2000-01-01' ? 'Tanggal Sejak paling awal 1 Januari 2000; periksa tahunnya' : v.statusSince > todayWita() ? 'Tanggal Sejak tidak boleh melewati hari ini' : undefined
  if (message) ctx.addIssue({ code: 'custom', path: ['statusSince'], message })
}

// One small form per card on the student record, and one for Tambah
export const dataDiriSchema = studentFields
  .pick({ name: true, nim: true, nik: true, gender: true, birthPlace: true, birthDate: true, phone: true, email: true, address: true, emergencyName: true, emergencyRelation: true, emergencyPhone: true })
  .superRefine(kontakDaruratRule)
// The student's own Data diri (SAK-10): only what they may change
export const myDataDiriSchema = studentFields.pick({ phone: true, address: true, emergencyName: true, emergencyRelation: true, emergencyPhone: true }).superRefine(kontakDaruratRule)
export type MyDataDiriInput = z.input<typeof myDataDiriSchema>
export type MyDataDiriValues = z.output<typeof myDataDiriSchema>
export const programSchema = studentFields.pick({ intakeYear: true, intakeWave: true, angkatan: true, jurusanId: true, level: true, cohortId: true, cameFromLevel: true })
export const statusSchema = studentFields.pick({ status: true, statusSince: true, statusReason: true }).superRefine(sinceRule)
export const newStudentSchema = studentFields.omit({ status: true, statusSince: true, statusReason: true })
export type DataDiriInput = z.input<typeof dataDiriSchema>
export type DataDiriValues = z.output<typeof dataDiriSchema>
export type ProgramInput = z.input<typeof programSchema>
export type ProgramValues = z.output<typeof programSchema>
export type StatusInput = z.input<typeof statusSchema>
export type StatusValues = z.output<typeof statusSchema>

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
  PROGRAM_HAS_PRIOR_GRADES: ['level'],
  PROGRAM_LOCKED: ['level'],
  CAME_FROM_NOT_LOWER: ['cameFromLevel'],
  CAME_FROM_CONTINUED: ['cameFromLevel'],
  COHORT_MISMATCH: ['cohortId'],
  NO_ACTIVE_TERM: ['cohortId'],
  SAME_PROGRAM: ['level', 'status'],
  STATUS_REASON_REQUIRED: ['statusReason'],
  NIM_LOCKED: ['nim'],
  BIRTH_REQUIRED: ['birthPlace', 'birthDate'],
}
export function errorField(e: { code: string; details?: unknown }, fields: readonly string[]): string | undefined {
  if (e.code === 'VALIDATION_ERROR') {
    const first = Array.isArray(e.details) ? (e.details[0] as { path?: unknown[] } | undefined)?.path?.[0] : undefined
    return typeof first === 'string' && fields.includes(first) ? first : undefined
  }
  return ERROR_FIELDS[e.code]?.find((f) => fields.includes(f))
}

// Training starts with Mulai magang and ends with Kembali dari tempat magang, so Ubah status never offers it, and from Training only leaves
export const statusOptions = (s: { status: string }) => MANUAL_STATUSES.filter((x) => x !== 'training' && (s.status !== 'training' || x !== 'in_house'))

// Lanjut program: only what the next program needs; the person, NIM and NIK carry over
export const continueFormSchema = z.object({
  level: required.pipe(z.enum(LEVELS)),
  jurusanId: z.string().min(1, 'Wajib dipilih'),
  intakeYear: z.string().min(1, 'Wajib dipilih'),
  intakeWave: z.enum(INTAKE_WAVES),
  angkatan,
  cohortId: z.string(),
})
export type ContinueFormInput = z.input<typeof continueFormSchema>
export type ContinueFormValues = z.output<typeof continueFormSchema>

// What the note under Kelas and the save toast say about the student's mata kuliah. The API moves them only for an
// In house student going to another kelas. A student left with no kelas leaves the old kelas's classes and joins none;
// one not In house joins none and stays on the old lists, marked. `status` is the one the save keeps (a Lulus student stays Lulus); `cleared` means a tahun
// masuk, gelombang or jurusan change emptied the kelas.
export function kelasMove(m: { from: string | null; to: string | null; toName?: string; status: string; cleared: boolean }): { note: string; toast: string } | null {
  if (m.from === m.to) return null
  const leave = m.from ? 'Ia keluar dari kelas kuliah di kelas lamanya' : ''
  if (!m.to) {
    const cleared = m.cleared ? 'Kelas dikosongkan karena tahun masuk, gelombang masuk atau jurusan berubah.' : ''
    // Not In house, rows of the old kelas are already marked (left_reason status) and a move doesn't take them off
    if (m.status !== 'in_house') return { note: [cleared, 'Bila ia ikut kelas kuliah di kelas lamanya semester ini, namanya tetap di sana, ditandai berhenti ikut. Ia tidak masuk kelas kuliah lain.'].filter(Boolean).join(' '), toast: '' }
    return { note: [cleared, `${leave} dan tidak masuk kelas kuliah lain.`].filter(Boolean).join(' '), toast: 'ia keluar dari kelas kuliah di kelas lamanya' }
  }
  if (m.status === 'in_house') {
    return m.from
      ? { note: `Kelas kuliahnya ikut pindah ke kelas ${m.toName}.`, toast: `kelas kuliahnya ikut pindah ke ${m.toName}` }
      : { note: `Ia masuk kelas kuliah di kelas ${m.toName}.`, toast: `ia masuk kelas kuliah di ${m.toName}` }
  }
  const only = `Kelas kuliah di kelas ${m.toName} hanya diikuti mahasiswa In house.`
  // Not In house, their rows there are already marked (left_reason status): they stay on those lists until the student is back
  return { note: m.from ? `Bila ia ikut kelas kuliah di kelas lamanya semester ini, namanya tetap di sana, ditandai berhenti ikut, sampai ia kembali In house. ${only}` : only, toast: '' }
}

/** Keluarkan's confirm on the Kelas page: emptying the kelas, said per status as on the student page (SAK-75) */
export const keluarkanNote = (status: string): string =>
  `${kelasMove({ from: 'this', to: null, status, cleared: false })!.note} Masukkan lagi lewat Tambah mahasiswa bila perlu.`

type Mover = { name: string; status: string; cohort: { name: string } | null }
/**
 * Tambah mahasiswa ke kelas, for the ticked students who leave another kelas: an In house one takes its kelas kuliah along
 * now; a Magang or Cuti one moves kelas now, keeps the old kelas's rows marked berhenti ikut, and joins toName's kelas
 * kuliah when back In house (students/classes.ts), as kelasMove says for one student (SAK-53). Null when no one moves.
 */
export function kelasMoves(picked: Mover[], toName: string): { count: number; footer: string; confirm: string } | null {
  const moving = picked.filter((s) => s.cohort)
  if (!moving.length) return null
  const now = moving.filter((s) => s.status === 'in_house')
  const later = moving.filter((s) => s.status !== 'in_house')
  const status = (s: Mover) => STUDENT_STATUS_LABELS[s.status as keyof typeof STUDENT_STATUS_LABELS] ?? s.status
  const they = later.length > 1 ? 'mereka' : 'ia'
  const fresh = picked.length - moving.length
  return {
    count: moving.length,
    footer: [
      now.length ? `${now.length} mahasiswa pindah dari kelas lain; kelas kuliahnya ikut pindah ke ${toName}.` : '',
      later.length ? `${later.length} mahasiswa Magang atau Cuti pindah kelas sekarang; kelas kuliahnya menyusul saat kembali In house.` : '',
    ].filter(Boolean).join(' '),
    confirm: [
      now.length ? `${now.map((s) => `${s.name} (dari ${s.cohort!.name})`).join(', ')} keluar dari kelas lamanya dan dari kelas kuliahnya mulai semester yang berjalan; kelas kuliah ${toName} untuk programnya menggantikannya.` : '',
      later.length ? `${later.map((s) => `${s.name} (${status(s)}, dari ${s.cohort!.name})`).join(', ')} pindah kelas sekarang, tetapi kelas kuliahnya belum: bila ${they} ikut kelas kuliah di kelas lamanya semester ini, namanya tetap di sana, ditandai berhenti ikut, dan ${they} masuk kelas kuliah ${toName} saat kembali In house.` : '',
      fresh ? `${fresh} mahasiswa lain yang belum punya kelas ikut ditambahkan.` : '',
    ].filter(Boolean).join(' '),
  }
}

// Asal options: the programs below the chosen one
export const levelsBelow = (level: Level): Level[] => LEVELS.slice(0, LEVELS.indexOf(level))
export const NO_ORIGIN = 'baru'
export const levelsAbove = (level: Level): Level[] => LEVELS.slice(LEVELS.indexOf(level) + 1)

type Entry = { status: string; level: Level; hasLaterProgram: boolean; origin: { kind: string }; graduation: unknown }
// Lanjut program: from In house, Cuti or Lulus, on the newest program entry, with a higher program to go to
export const canContinue = (s: Entry): boolean => ['in_house', 'cuti', 'lulus'].includes(s.status) && !s.hasLaterProgram && levelsAbove(s.level).length > 0
// Urungkan lanjut program: an In house continued entry with no wisuda data. Its place and pembimbing may be a carried D2
// magang, and its classes may be ones it joined itself, so the API judges those (CONTINUE_IN_USE)
export const canCancelContinue = (s: Entry): boolean =>
  s.origin.kind === 'lanjut' && s.status === 'in_house' && !s.hasLaterProgram && !s.graduation

// A student's own save refused because Bagian Akademik changed the record after the page loaded (STUDENT_CHANGED): the staff
// message names the staff member and says Batalkan, so the student gets their own; the page then reloads what is stored
export function myDataDiriConflict(e: unknown): string | undefined {
  if (typeof e === 'object' && e !== null && 'code' in e && e.code === 'STUDENT_CHANGED') return 'Bagian Akademik baru saja mengubah data diri Anda. Isian di bawah sudah diperbarui; periksa, lalu simpan lagi.'
}
