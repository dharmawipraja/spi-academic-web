import { z } from 'zod'
import { LEVELS, STUDENT_STATUSES } from './labels'

// Digits only, dots allowed as thousands separators; blank means 0. NaN when invalid.
export const parseAmount = (s: string): number => {
  const t = s.trim()
  if (t === '') return 0
  return /^\d+(\.\d{3})*$|^\d+$/.test(t) ? Number(t.replaceAll('.', '')) : Number.NaN
}

// Keeps only the entries whose value differs from the original, so a stale save can't overwrite a colleague's change.
export function changedFields<T extends Record<string, unknown>>(original: T, next: T): Partial<T> {
  const out: Partial<T> = {}
  for (const k of Object.keys(next) as (keyof T)[]) if (next[k] !== original[k]) out[k] = next[k]
  return out
}

const required = z.string().min(1, 'Wajib dipilih')
const amount = z.string().refine((s) => !Number.isNaN(parseAmount(s)), 'Isi angka saja, titik boleh dipakai sebagai pemisah ribuan')
const payment = { totalFee: amount, paidAmount: amount }
// The same rule as the API's: no more paid than the total. Skipped while either isn't a number (NaN never compares greater).
const withinTotal = (v: { totalFee: string; paidAmount: string }, ctx: z.RefinementCtx) => {
  if (parseAmount(v.paidAmount) > parseAmount(v.totalFee)) ctx.addIssue({ code: 'custom', path: ['paidAmount'], message: 'Sudah dibayar tidak boleh lebih dari Total bayar' })
}

// Sisa bayar as the form stands, for the hint under the fields; NaN while either amount isn't a number
export const remaining = (totalFee: string, paidAmount: string): number => parseAmount(totalFee) - parseAmount(paidAmount)

export const studentFormSchema = z.object({
  // The API upper-cases the NIM too, so lower-case input is fine.
  nim: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9./-]{2,19}$/, 'NIM 3-20 karakter: huruf, angka, titik, garis miring atau tanda hubung'),
  name: z.string().trim().min(1, 'Nama lengkap wajib diisi'),
  gender: required.pipe(z.enum(['l', 'p'])),
  status: z.enum(STUDENT_STATUSES),
  intakeYear: z.string().min(1, 'Wajib dipilih'),
  intakeTerm: required.pipe(z.enum(['ganjil', 'genap'])),
  level: required.pipe(z.enum(LEVELS)),
  jurusanId: z.string().min(1, 'Wajib dipilih'),
  ...payment,
  email: z.union([z.literal(''), z.email('Email tidak valid')]),
  phone: z.string().trim(),
  cohortId: z.string(),
  ojtPlace: z.string().trim().max(200, 'Maksimal 200 karakter'),
  supervisorId: z.string(),
}).superRefine(withinTotal)
export type StudentFormInput = z.input<typeof studentFormSchema>
export type StudentFormValues = z.output<typeof studentFormSchema>

// Staf Keuangan's form: only the two amounts
export const paymentFormSchema = z.object(payment).superRefine(withinTotal)
export type PaymentFormValues = z.output<typeof paymentFormSchema>
