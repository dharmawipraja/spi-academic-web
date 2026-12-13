import { expect, test } from 'vitest'
import { isStudentOnly, roleOptions } from './roles'

// SAK-22: the API refuses Reset Kata Sandi for these; their password goes by email through Aktifkan akun login
test('a mahasiswa without a pegawai role is student-only', () => {
  expect(isStudentOnly(['mahasiswa'])).toBe(true)
  expect(isStudentOnly(['mahasiswa', 'dosen'])).toBe(false)
  expect(isStudentOnly(['admin_sistem'])).toBe(false)
  expect(isStudentOnly([])).toBe(false)
})

// SAK-86: a student role comes with student data from the Mahasiswa page; Atur Peran only keeps one already there
test('Atur Peran offers the pegawai roles, plus a student role only on an account that has it', () => {
  expect(roleOptions(['dosen'])).toEqual(['admin_sistem', 'staf_akademik', 'pimpinan', 'dosen'])
  expect(roleOptions(['mahasiswa', 'dosen'])).toEqual(['admin_sistem', 'staf_akademik', 'pimpinan', 'dosen', 'mahasiswa'])
})
