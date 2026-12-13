import { expect, test } from 'vitest'
import { formatWita } from './format'
import { isLunas, kasirNote, lunasTickNote, paymentState, titleCaseName } from './payment'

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

// SAK-111: with no Total bayar at kasir, Staf Akademik's tick Lunas, dikonfirmasi keuangan makes the entry lunas; once
// kasir has a Total bayar, kasir's figures decide and the tick no longer counts
test('paymentState: with no Total bayar a ticked entry is dikonfirmasi; with one, kasir decides', () => {
  const at = '2026-12-13T02:00:00.000Z'
  expect(paymentState({ ...s(null, null, null), lunasConfirmedAt: at })).toBe('dikonfirmasi')
  expect(paymentState({ ...s(null, 100, null), lunasConfirmedAt: at })).toBe('dikonfirmasi')
  expect(paymentState({ ...s(20_000_000, 15_500_000, 4_500_000), lunasConfirmedAt: at })).toBe('belum_lunas')
  expect(paymentState({ ...s(null, null, null), lunasConfirmedAt: null })).toBe('tidak_tersedia')
  expect(isLunas('dikonfirmasi') && isLunas('lunas') && !isLunas('belum_diisi')).toBe(true)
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

// SAK-111: the line under the tick on the Pembayaran card; none once kasir has a Total bayar and the entry isn't ticked
test('lunasTickNote: who ticked and when, how to use it, or that kasir now decides', () => {
  const at = '2026-12-13T02:00:00.000Z'
  const t = (totalFee: number | null, lunasConfirmedAt: string | null) => lunasTickNote({ totalFee, lunasConfirmedAt, lunasConfirmedBy: lunasConfirmedAt ? 'Ibu Sari' : null })
  expect(t(null, at)).toBe(`Dicentang Ibu Sari, ${formatWita(at)}`)
  expect(t(null, null)).toBe('Centang setelah keuangan mengonfirmasi biaya kuliah program ini lunas. Berlaku sampai kasir mencatat Total bayar.')
  expect(t(20_000_000, at)).toBe('Kasir sudah mencatat Total bayar, jadi centang ini tidak dipakai lagi.')
  expect(t(20_000_000, null)).toBeNull()
})

test('kasirNote: a tick does not turn "no figures" into a last copy (SAK-111)', () => {
  const at = '2026-12-13T02:00:00.000Z'
  expect(kasirNote({ totalFee: null, paidAmount: null, outstandingBalance: null, kasirSyncedAt: null, lunasConfirmedAt: at })).toBe('Kasir belum tersambung')
  expect(kasirNote({ totalFee: null, paidAmount: null, outstandingBalance: null, kasirSyncedAt: at, lunasConfirmedAt: at })).toBe('NIM ini tidak ditemukan di kasir')
})
