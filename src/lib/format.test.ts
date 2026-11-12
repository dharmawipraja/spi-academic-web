import { expect, test } from 'vitest'
import { currentYearWita, formatRupiah, formatTanggal, formatTanggalWita, formatWita, joinNames, todayWita } from './format'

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

test('joinNames shows five names at most', () => {
  expect(joinNames([])).toBe('')
  expect(joinNames(['A', 'B', 'C'])).toBe('A, B, C')
  expect(joinNames(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C, D, E')
  expect(joinNames(['A', 'B', 'C', 'D', 'E', 'F', 'G'])).toBe('A, B, C, D, E dan 2 lainnya')
})
