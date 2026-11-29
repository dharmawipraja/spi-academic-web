import { expect, test } from 'vitest'
import { currentYearWita, formatRupiah, formatTanggal, formatTanggalWita, formatWita, todayWita, formatPercent } from './format'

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
