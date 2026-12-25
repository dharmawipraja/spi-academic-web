import { z } from 'zod'
import { ApiError } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import type { EmployeeRole } from '@/lib/roles'
import { phoneField } from '@/lib/student-form'

export type Employee = components['schemas']['EmployeeSummary']
export type CourseRef = Employee['courses'][number]

// The API's limits (fields.ts, employees/routes.ts), so a refusal marks the field instead of a bare toast
const emailText = z.string().trim().max(200, 'Email maksimal 200 karakter')
const email = emailText.pipe(z.email('Email tidak valid'))
const fields = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(200, 'Nama maksimal 200 karakter'),
  email,
  phone: phoneField,
  employeeNumber: z.string().trim().max(50, 'NIP maksimal 50 karakter'),
  position: z.string().trim().max(200, 'Jabatan maksimal 200 karakter'),
})

/** Tambah pegawai */
export const newEmployeeSchema = fields.extend({
  roles: z.array(z.string()).min(1, 'Pilih minimal satu peran'),
  courses: z.array(z.custom<CourseRef>()),
  sendEmail: z.boolean(),
})
export type NewEmployeeValues = z.infer<typeof newEmployeeSchema>
export const NEW_EMPLOYEE: NewEmployeeValues = { name: '', email: '', phone: '', employeeNumber: '', position: '', roles: [], courses: [], sendEmail: true }

/** The POST body: an empty optional field is left out, and only a dosen has mata kuliah */
export const newEmployeeBody = (v: NewEmployeeValues) => ({
  name: v.name,
  email: v.email,
  phone: v.phone || undefined,
  employeeNumber: v.employeeNumber || undefined,
  position: v.position || undefined,
  roles: v.roles as EmployeeRole[],
  courseIds: v.roles.includes('dosen') ? v.courses.map((c) => c.id) : undefined,
  sendEmail: v.sendEmail,
})

/** Ubah: a stored email can be changed but not emptied; an account stored without one may be saved without one */
export const employeeEditSchema = (hadEmail: boolean) =>
  hadEmail ? fields : fields.extend({ email: emailText.refine((v) => v === '' || z.email().safeParse(v).success, 'Email tidak valid') })
export type EmployeeEditValues = z.infer<typeof fields>
export const employeeEditValues = (e: Employee): EmployeeEditValues => ({ name: e.name, email: e.email ?? '', phone: e.phone ?? '', employeeNumber: e.employeeNumber ?? '', position: e.position ?? '' })

/** The PATCH body: an emptied optional field is cleared, and an empty email is no change */
export const employeeEditBody = (v: EmployeeEditValues) => ({
  name: v.name,
  email: v.email || undefined,
  phone: v.phone || null,
  employeeNumber: v.employeeNumber || null,
  position: v.position || null,
})

/** The field a refused save belongs under, if any */
export const takenField = (e: unknown): 'email' | 'employeeNumber' | undefined =>
  e instanceof ApiError ? ({ EMAIL_TAKEN: 'email', EMPLOYEE_NUMBER_TAKEN: 'employeeNumber' } as const)[e.code] : undefined
