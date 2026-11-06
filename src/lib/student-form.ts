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
  outstandingBalance: z.string().refine((s) => !Number.isNaN(parseAmount(s)), 'Isi angka saja, titik boleh dipakai sebagai pemisah ribuan'),
  email: z.union([z.literal(''), z.email('Email tidak valid')]),
  phone: z.string().trim(),
  cohortId: z.string(),
  ojtPlace: z.string().trim().max(200, 'Maksimal 200 karakter'),
  supervisorId: z.string(),
})
export type StudentFormInput = z.input<typeof studentFormSchema>
export type StudentFormValues = z.output<typeof studentFormSchema>
