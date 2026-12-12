import { expect, test } from 'vitest'
import { isStudentOnly } from './roles'

// SAK-22: the API refuses Reset Kata Sandi for these; their password goes by email through Aktifkan akun login
test('a mahasiswa without a pegawai role is student-only', () => {
  expect(isStudentOnly(['mahasiswa'])).toBe(true)
  expect(isStudentOnly(['mahasiswa', 'dosen'])).toBe(false)
  expect(isStudentOnly(['admin_sistem'])).toBe(false)
  expect(isStudentOnly([])).toBe(false)
})
