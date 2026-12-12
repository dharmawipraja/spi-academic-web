import { expect, test } from 'vitest'
import { formatWita } from './format'
import { kasirNote, paymentState, titleCaseName } from './payment'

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

// SAK-52: a student the last sync left alone shows the last good copy and why, not that run's time
test('kasirNote: the sync time, or the last good copy and why the sync skipped this student', () => {
  const at = '2026-12-12T02:00:00.000Z'
  const n = (paidAmount: number | null, kasirSyncedAt: string | null, kasirSkipped?: 'ambiguous' | 'negative' | 'kept' | null) =>
    kasirNote({ totalFee: 1000, paidAmount, outstandingBalance: paidAmount === null ? null : 1000 - paidAmount, kasirSyncedAt, kasirSkipped })
  expect(n(500, at)).toBe(`Data dari kasir per ${formatWita(at)}`)
  expect(n(500, null)).toBe('Kasir belum tersambung; angka ini salinan terakhir')
  expect(n(500, at, 'negative')).toBe('Salinan terakhir: kasir mencatat angka minus untuk NIM ini, jadi angkanya tidak dipakai sampai kasir membetulkannya')
  expect(n(500, at, 'ambiguous')).toBe('Salinan terakhir: NIM ini tercatat lebih dari sekali di kasir, jadi angkanya belum bisa dipakai')
  expect(n(500, at, 'kept')).toBe('Salinan terakhir: kasir tidak mengirim NIM ini pada sinkron terakhir')
  // No figures yet: listed twice is not "not found"
  expect(n(null, at)).toBe('NIM ini tidak ditemukan di kasir')
  expect(n(null, at, 'ambiguous')).toBe('NIM ini tercatat lebih dari sekali di kasir, jadi angkanya belum bisa dipakai')
  expect(n(null, at, 'negative')).toBe('Kasir mencatat angka minus untuk NIM ini, jadi angkanya tidak dipakai sampai kasir membetulkannya')
  expect(n(null, null)).toBe('Kasir belum tersambung')
})
