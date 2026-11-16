import { expect, test } from 'vitest'
import { paymentState, titleCaseName } from './payment'

const s = (totalFee: number | null, paidAmount: number | null, outstandingBalance: number | null) => ({ totalFee, paidAmount, outstandingBalance })

test('paymentState: not in kasir, total not entered, paid up, still owing', () => {
  expect(paymentState(s(null, null, null))).toBe('tidak_tersedia')
  expect(paymentState(s(20_000_000, null, null))).toBe('tidak_tersedia')
  expect(paymentState(s(null, 100, null))).toBe('belum_diisi')
  expect(paymentState(s(20_000_000, 20_000_000, 0))).toBe('lunas')
  expect(paymentState(s(20_000_000, 15_500_000, 4_500_000))).toBe('belum_lunas')
})

test('paymentState: paying more than the total is still Lunas', () => {
  expect(paymentState(s(20_000_000, 20_000_500, -500))).toBe('lunas')
})

test('titleCaseName tidies spacing and case', () => {
  expect(titleCaseName('I KOMANG  JUNI ARTAWAN ')).toBe('I Komang Juni Artawan')
  expect(titleCaseName('ni luh ayu')).toBe('Ni Luh Ayu')
})
