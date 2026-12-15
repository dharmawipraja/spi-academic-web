import { expect, test } from 'vitest'
import { COURSE_FIELD_LABELS, courseFields } from './course-form'

const parse = (v: object) => courseFields.safeParse({ code: ' MK101 ', name: ' Food Service ', nameIndonesian: ' Tata Hidang ', sks: '3', ...v })
const messages = (v: object) => parse(v).error?.issues.map((i) => [i.path.join('.'), i.message])

test('a mata kuliah: trimmed text, SKS from the number box', () => {
  expect(parse({}).data).toEqual({ code: 'MK101', name: 'Food Service', nameIndonesian: 'Tata Hidang', sks: 3 })
})

test('each text is required; SKS is a whole number from 1 to 20', () => {
  expect(messages({ code: ' ', name: '', nameIndonesian: '' })).toEqual([
    ['code', 'Kode mata kuliah wajib diisi'],
    ['name', 'Nama bahasa Inggris wajib diisi'],
    ['nameIndonesian', 'Nama bahasa Indonesia wajib diisi'],
  ])
  expect(messages({ sks: '0' })).toEqual([['sks', 'SKS harus angka 1 sampai 20']])
  expect(messages({ sks: '21' })).toEqual([['sks', 'SKS harus angka 1 sampai 20']])
  expect(messages({ sks: '2.5' })).toEqual([['sks', 'SKS harus bilangan bulat']])
  expect(parse({ sks: 20 }).success).toBe(true)
})

test('every field has its label', () => {
  expect(Object.keys(COURSE_FIELD_LABELS)).toEqual(Object.keys(courseFields.shape))
})
