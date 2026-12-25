import { expect, test } from 'vitest'
import { ApiError } from '@/lib/api/client'
import { type Employee, NEW_EMPLOYEE, employeeEditBody, employeeEditSchema, employeeEditValues, newEmployeeBody, newEmployeeSchema, takenField } from './employee-form'

const mk = { id: 'c1', code: 'FBS101', name: 'Tata Hidang' }
const filled = { ...NEW_EMPLOYEE, name: 'Sari', email: 'sari@contoh.id', roles: ['dosen'], courses: [mk] }
const employee = { userId: 'u1', name: 'Sari', email: 'sari@contoh.id', phone: null, employeeNumber: 'NIP-1', position: null, roles: ['dosen'], courses: [mk], isActive: true, dosenOnly: true } as Employee
// The messages by field, as the form shows them
const refused = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) => Object.fromEntries((r.error?.issues ?? []).map((i) => [i.path[0], i.message]))

test('Tambah asks for a name, an email and at least one role, each under its own field', () => {
  expect(refused(newEmployeeSchema.safeParse(NEW_EMPLOYEE))).toEqual({ name: 'Nama wajib diisi', email: 'Email tidak valid', roles: 'Pilih minimal satu peran' })
  expect(newEmployeeSchema.safeParse(filled).success).toBe(true)
})

test('both forms keep to the API\'s lengths and No HP', () => {
  const long = { name: 'a'.repeat(201), email: `${'a'.repeat(200)}@contoh.id`, phone: '12', employeeNumber: '9'.repeat(51), position: 'a'.repeat(201) }
  const messages = { name: 'Nama maksimal 200 karakter', email: 'Email maksimal 200 karakter', phone: 'Nomor HP tidak valid', employeeNumber: 'NIP maksimal 50 karakter', position: 'Jabatan maksimal 200 karakter' }
  expect(refused(newEmployeeSchema.safeParse({ ...filled, ...long }))).toEqual(messages)
  expect(refused(employeeEditSchema(true).safeParse(long))).toEqual(messages)
})

test('Ubah keeps a stored email from being emptied; an account stored without one may stay without', () => {
  const none = { ...employeeEditValues(employee), email: ' ' }
  expect(refused(employeeEditSchema(true).safeParse(none))).toEqual({ email: 'Email tidak valid' })
  expect(employeeEditSchema(false).safeParse(none).success).toBe(true)
  expect(refused(employeeEditSchema(false).safeParse({ ...none, email: 'sari' }))).toEqual({ email: 'Email tidak valid' })
  expect(employeeEditSchema(false).safeParse({ ...none, email: 'sari@contoh.id' }).success).toBe(true)
})

test('Tambah leaves empty fields out, and sends mata kuliah only for a dosen', () => {
  expect(newEmployeeBody(filled)).toEqual({ name: 'Sari', email: 'sari@contoh.id', phone: undefined, employeeNumber: undefined, position: undefined, roles: ['dosen'], courseIds: ['c1'], sendEmail: true })
  // Picked while Dosen was ticked, then Dosen unticked
  expect(newEmployeeBody({ ...filled, roles: ['pimpinan'] }).courseIds).toBeUndefined()
})

test('Ubah clears an emptied field, and leaves out an empty email', () => {
  expect(employeeEditValues(employee)).toEqual({ name: 'Sari', email: 'sari@contoh.id', phone: '', employeeNumber: 'NIP-1', position: '' })
  expect(employeeEditBody({ name: 'Sari', email: '', phone: '', employeeNumber: '', position: 'Lektor' })).toEqual({ name: 'Sari', email: undefined, phone: null, employeeNumber: null, position: 'Lektor' })
})

test('an email or NIP already in use goes under its field; anything else has no field', () => {
  expect(takenField(new ApiError(409, 'EMAIL_TAKEN', 'x'))).toBe('email')
  expect(takenField(new ApiError(409, 'EMPLOYEE_NUMBER_TAKEN', 'x'))).toBe('employeeNumber')
  expect(takenField(new ApiError(403, 'FORBIDDEN', 'x'))).toBeUndefined()
  expect(takenField(new Error('x'))).toBeUndefined()
})
