import { expect, test } from 'vitest'
import { formatTanggal } from './format'
import { dateError, lamaText, magangColumn, MAGANG_LISTS, MAGANG_SKIP_TEXT, moveMinDate } from './magang'

test('lamaText: a dash for an unknown Mulai, weeks under a month, then whole months', () => {
  expect(lamaText(null)).toBe('–')
  expect(lamaText('2026-11-14', '2026-11-17')).toBe('< 1 mgg')
  expect(lamaText('2026-10-27', '2026-11-17')).toBe('3 mgg')
  expect(lamaText('2026-03-03', '2026-11-17')).toBe('8 bln')
})

test('lamaText counts calendar months between the two days', () => {
  expect(lamaText('2026-10-17', '2026-11-17')).toBe('1 bln')
  expect(lamaText('2026-10-18', '2026-11-17')).toBe('4 mgg')
  expect(lamaText('2025-11-17', '2026-11-17')).toBe('12 bln')
})

test('the three lists and the skip reasons, in the words staff see', () => {
  expect(MAGANG_LISTS.map((l) => l.label)).toEqual(['Belum magang', 'Sedang magang', 'Menunggu laporan'])
  expect(MAGANG_SKIP_TEXT.TANGGAL_PINDAH).toBe('tanggal pindah harus setelah mulai di tempat sekarang')
})

test('dateError: filled, from 2000 on, not after today WITA', () => {
  expect(dateError('', '2026-11-17')).toBe('Isi tanggalnya.')
  expect(dateError('1999-12-31', '2026-11-17')).toBe('Tanggal paling awal 1 Januari 2000; periksa tahunnya.')
  expect(dateError('2026-11-18', '2026-11-17')).toBe('Tanggal tidak boleh melewati hari ini.')
  expect(dateError('2026-11-17', '2026-11-17')).toBeUndefined()
})

test('dateError with a first allowed day refuses an earlier one', () => {
  expect(dateError('2026-11-10', '2026-11-17', '2026-11-11')).toBe(`Tanggal paling awal ${formatTanggal('2026-11-11')}.`)
  expect(dateError('2026-11-11', '2026-11-17', '2026-11-11')).toBeUndefined()
  expect(dateError('', '2026-11-17', '2026-11-11')).toBe('Isi tanggalnya.')
})

test('moveMinDate: the day after the current place began, across month and year ends; nothing when unknown', () => {
  expect(moveMinDate('2026-11-10')).toBe('2026-11-11')
  expect(moveMinDate('2026-11-30')).toBe('2026-12-01')
  expect(moveMinDate('2026-12-31')).toBe('2027-01-01')
  expect(moveMinDate('2028-02-28')).toBe('2028-02-29')
  expect(moveMinDate(null)).toBeUndefined()
})

test('magangColumn: the place while Training, "Selesai · place" once it ended Selesai, else nothing', () => {
  const m = (endedAs: 'selesai' | 'berhenti' | null) => ({ endedAs })
  expect(magangColumn('training', m(null), 'Hotel A')).toBe('Hotel A')
  expect(magangColumn('in_house', m('selesai'), 'Hotel A')).toBe('Selesai · Hotel A')
  expect(magangColumn('lulus', m('selesai'), 'Hotel A')).toBe('Selesai · Hotel A')
  expect(magangColumn('in_house', m(null), 'Hotel A')).toBeNull()
  expect(magangColumn('in_house', m('selesai'), undefined)).toBeNull()
  // Berhenti doesn't count as a magang done (spec §4): Cuti, Keluar, or back In house from Cuti
  expect(magangColumn('cuti', m('berhenti'), 'Hotel A')).toBeNull()
  expect(magangColumn('keluar', m('berhenti'), 'Hotel A')).toBeNull()
  expect(magangColumn('in_house', m('berhenti'), 'Hotel A')).toBeNull()
})
