import { expect, test } from 'vitest'
import { kasirNimNote, sameNim } from './kasir-nim'

const found = { status: 'found' as const, nim: '26FBS1001', name: 'Ayu Lestari', totalFee: 1000, paidAmount: 500 }
const missing = { status: 'missing' as const }
const down = { status: 'unavailable' as const, message: 'Kasir tidak bisa dihubungi' }

test('kasirNimNote: a new student, or one kasir has not matched, can still be saved', () => {
  expect(kasirNimNote(undefined)).toBeNull()
  expect(kasirNimNote(found)).toEqual({ tone: 'muted', text: 'Ada di kasir: Ayu Lestari' })
  expect(kasirNimNote(missing)).toEqual({ tone: 'warn', text: 'NIM ini belum ada di kasir. Mahasiswa tetap bisa disimpan, tapi data pembayarannya belum bisa ditampilkan.' })
  expect(kasirNimNote(down)).toEqual({ tone: 'muted', text: 'Kasir tidak bisa dihubungi. NIM belum dicek; mahasiswa tetap bisa disimpan.' })
})

test('kasirNimNote: a student kasir matched says what the API will answer (NIM_LOCKED)', () => {
  expect(kasirNimNote(found, true)).toEqual({ tone: 'muted', text: 'Ada di kasir: Ayu Lestari' })
  expect(kasirNimNote(missing, true)).toEqual({ tone: 'warn', text: 'NIM ini belum ada di kasir, jadi tidak bisa dipakai: NIM mahasiswa ini hanya bisa diganti ke NIM lain yang ada di kasir.' })
  // The trailing dot of the API message is not doubled
  expect(kasirNimNote({ ...down, message: 'Kasir belum diatur.' }, true)).toEqual({ tone: 'muted', text: 'Kasir belum diatur. NIM ini belum bisa diganti sekarang; coba lagi sebentar lagi.' })
})

test('sameNim ignores case and the spaces around, as the API does', () => {
  expect(sameNim(' 26fbs1001 ', '26FBS1001')).toBe(true)
  expect(sameNim('26FBS1002', '26FBS1001')).toBe(false)
})

test('kasirNimNote: a NIM kasir lists twice shows the API message, not "belum ada di kasir"', () => {
  const twice = { status: 'ambiguous' as const, message: 'NIM ini tercatat lebih dari sekali di kasir.' }
  expect(kasirNimNote(twice)).toEqual({ tone: 'warn', text: twice.message })
  expect(kasirNimNote(twice, true)).toEqual({ tone: 'warn', text: twice.message })
})

test('kasirNimNote: a NIM kasir lists with a minus amount names the student and warns, as the save will (SAK-83)', () => {
  const minus = { status: 'unusable' as const, nim: '26FBS1001', name: 'Ayu Lestari', message: 'Kasir mencatat angka minus untuk NIM ini.' }
  expect(kasirNimNote(minus)).toEqual({ tone: 'warn', text: 'Ada di kasir: Ayu Lestari. Kasir mencatat angka minus untuk NIM ini.' })
  expect(kasirNimNote(minus, true)).toEqual({ tone: 'warn', text: 'Ada di kasir: Ayu Lestari. Kasir mencatat angka minus untuk NIM ini.' })
})
