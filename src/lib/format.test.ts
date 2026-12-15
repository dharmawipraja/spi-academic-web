import { expect, test } from 'vitest'
import { currentYearWita, formatJamWita, pastDayError, formatRupiah, formatTanggal, formatTanggalWita, formatWita, todayWita, formatPercent } from './format'

test('formatWita shows the WITA clock time', () => {
  const s = formatWita('2026-11-03T16:30:00Z')
  expect(s).toContain('4 Nov 2026')
  expect(s).toContain('00.30')
})

test('formatTanggalWita shows the WITA date only', () => {
  expect(formatTanggalWita('2026-11-03T16:30:00Z')).toBe('4 Nov 2026')
  expect(formatTanggal('2026-11-03')).toBe('3 Nov 2026')
})

test('currentYearWita rolls over at WITA midnight, not UTC', () => {
  expect(currentYearWita(new Date('2026-12-31T16:30:00Z'))).toBe(2027)
  expect(currentYearWita(new Date('2026-12-31T15:30:00Z'))).toBe(2026)
})

test('formatRupiah', () => {
  expect(formatRupiah(4500000)).toBe('Rp 4.500.000')
  expect(formatRupiah(0)).toBe('Rp 0')
})

test('todayWita rolls over at WITA midnight, not UTC', () => {
  expect(todayWita(new Date('2026-12-31T16:30:00Z'))).toBe('2027-01-01')
  expect(todayWita(new Date('2026-12-31T15:30:00Z'))).toBe('2026-12-31')
})

test('formatPercent rounds to a whole percent, and has no answer for nothing to divide', () => {
  expect(formatPercent(1, 3)).toBe('33%')
  expect(formatPercent(2, 3)).toBe('67%')
  expect(formatPercent(0, 5)).toBe('0%')
  expect(formatPercent(0, 0)).toBe('–')
})

test('formatJamWita: an instant as the WITA clock shows it, HH:MM, with midnight as 00', () => {
  expect(formatJamWita('2026-11-18T06:05:00Z')).toBe('14:05')
  expect(formatJamWita('2026-12-16T16:05:00Z')).toBe('00:05')
  expect(formatJamWita('2026-12-16T15:59:00Z')).toBe('23:59')
})

test('pastDayError: a day that already happened is from 1 Januari 2000 on and not after today WITA; empty is the caller\'s', () => {
  const today = '2026-12-16'
  expect(pastDayError('', 'Tanggal Sejak', today)).toBeUndefined()
  expect(pastDayError('2000-01-01', 'Tanggal Sejak', today)).toBeUndefined()
  expect(pastDayError(today, 'Tanggal Sejak', today)).toBeUndefined()
  expect(pastDayError('1999-12-31', 'Tanggal Sejak', today)).toBe('Tanggal Sejak paling awal 1 Januari 2000; periksa tahunnya')
  expect(pastDayError('0202-05-01', 'Tanggal', today)).toBe('Tanggal paling awal 1 Januari 2000; periksa tahunnya')
  expect(pastDayError('2026-12-17', 'Tanggal', today)).toBe('Tanggal tidak boleh melewati hari ini')
})
