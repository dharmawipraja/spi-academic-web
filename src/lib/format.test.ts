import { expect, test } from 'vitest'
import { angkatanValue, currentYearWita, formatAngkatan, formatRupiah, formatTanggalWita, formatWita } from './format'

test('formatWita shows the WITA clock time', () => {
  const s = formatWita('2026-11-03T16:30:00Z')
  expect(s).toContain('4 Nov 2026')
  expect(s).toContain('00.30')
})

test('formatTanggalWita shows the WITA date only', () => {
  expect(formatTanggalWita('2026-11-03T16:30:00Z')).toBe('4 Nov 2026')
})

test('currentYearWita rolls over at WITA midnight, not UTC', () => {
  expect(currentYearWita(new Date('2026-12-31T16:30:00Z'))).toBe(2027)
  expect(currentYearWita(new Date('2026-12-31T15:30:00Z'))).toBe(2026)
})

test('formatRupiah and formatAngkatan', () => {
  expect(formatRupiah(4500000)).toBe('Rp 4.500.000')
  expect(formatRupiah(0)).toBe('Rp 0')
  expect(formatAngkatan(2026, 'genap')).toBe('2026 Genap')
  expect(angkatanValue(2026, 'genap')).toBe('2026-genap')
})
