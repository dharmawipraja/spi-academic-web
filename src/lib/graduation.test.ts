import { expect, test } from 'vitest'
import { GRADUATION_STATUS_LABELS, STAGE_CHIP_LABELS, actionFits, actionTargets, ceremonyPassed, fromWitaInput, isPastDeadline, toWitaInput, wisudaPreview, wisudaSteps } from './graduation'
import type { Candidate, MyGraduation } from './graduation'

const candidate = (over: Partial<Candidate> & { name: string }): Candidate => ({
  id: over.name,
  studentProfileId: over.name,
  nim: '24FBS1001',
  jurusanCode: 'FBS',
  level: 'd1',
  phone: null,
  laporan: { driveId: 'd', name: 'laporan.pdf', url: 'https://drive.google.com/file/d/d/view', uploadedAt: '2027-02-02T00:00:00.000Z' },
  tuition: { totalFee: 20_000_000, outstandingBalance: 0, lunas: true },
  feePaidAt: '2027-02-10T00:00:00.000Z',
  status: 'sudah_bayar',
  reason: null,
  ...over,
})

test('the deadline is a WITA date', () => {
  expect(isPastDeadline('2027-03-31', new Date('2027-03-31T15:59:00Z'))).toBe(false) // 23:59 WITA
  expect(isPastDeadline('2027-03-31', new Date('2027-03-31T16:00:00Z'))).toBe(true) // 00:00 WITA, the next day
  // A round can be closed from the moment its ceremony starts; with no date, never
  expect([ceremonyPassed(null), ceremonyPassed('2027-06-12T01:00:00.000Z', new Date('2027-06-12T00:59:00Z')), ceremonyPassed('2027-06-12T01:00:00.000Z', new Date('2027-06-12T01:00:00Z'))]).toEqual([false, false, true])
})

test('the preview splits who can be set to Wisuda', () => {
  const ready = candidate({ name: 'Ayu' })
  const owes = candidate({ name: 'Budi', tuition: { totalFee: 20_000_000, outstandingBalance: 4_500_000, lunas: false } })
  const empty = candidate({ name: 'Citra', tuition: { totalFee: null, outstandingBalance: null, lunas: false } })
  const unpaid = candidate({ name: 'Dewi', feePaidAt: null, status: 'belum_bayar' })
  const already = candidate({ name: 'Eka', status: 'wisuda' })
  const { ready: yes, blocked } = wisudaPreview([ready, owes, empty, unpaid, already])
  expect(yes.map((c) => c.name)).toEqual(['Ayu'])
  expect(blocked.map((b) => [b.row.name, b.why])).toEqual([
    ['Budi', 'Biaya kuliah belum lunas · Rp 4.500.000'],
    ['Citra', 'Biaya kuliah belum lunas · Belum diisi'],
    ['Dewi', 'Biaya wisuda belum dibayar'],
    ['Eka', 'Statusnya Wisuda'],
  ])
})

test('the ceremony time is typed and shown in WITA', () => {
  expect(toWitaInput('2027-06-12T01:00:00.000Z')).toBe('2027-06-12T09:00')
  expect(fromWitaInput('2027-06-12T09:00')).toBe('2027-06-12T09:00:00+08:00')
  expect(toWitaInput(null)).toBe('')
  expect(fromWitaInput('')).toBeNull()
})

const mine = (over: Partial<MyGraduation> = {}): MyGraduation => ({
  status: 'belum_bayar',
  reason: null,
  laporanUploadedAt: '2027-02-02T02:00:00.000Z',
  tuition: { totalFee: 20_000_000, outstandingBalance: 4_500_000, lunas: false },
  feePaid: false,
  round: { name: 'Gelombang 1 · 2027', paymentDeadline: '2027-03-31', paymentInstructions: 'Rp 1.500.000 ke BCA', ceremonyAt: null, location: null },
  ...over,
})

test('the student checklist follows where they stand', () => {
  expect(wisudaSteps(mine()).map((s) => [s.label, s.done, s.note])).toEqual([
    ['Laporan akhir diterima', true, '2 Feb 2027'],
    ['Biaya kuliah lunas', false, 'Sisa Rp 4.500.000'],
    ['Bayar biaya wisuda', false, 'Batas 31 Mar 2027'],
    ['Terdaftar wisuda', false, 'Setelah semua di atas selesai'],
  ])
  const empty = wisudaSteps(mine({ tuition: { totalFee: null, outstandingBalance: null, lunas: false } }))
  expect(empty[1].note).toBe('Belum diisi; tanyakan ke bagian keuangan')
  const waiting = wisudaSteps(mine({ status: 'menunggu', round: null, feePaid: true, tuition: { totalFee: 0, outstandingBalance: 0, lunas: true } }))
  expect(waiting.map((s) => [s.done, s.note])).toEqual([[true, '2 Feb 2027'], [true, undefined], [true, undefined], [false, 'Gelombang berikutnya belum dibuka']])
  expect(wisudaSteps(mine({ status: 'wisuda', feePaid: true, tuition: { totalFee: 20_000_000, outstandingBalance: 0, lunas: true } })).every((s) => s.done)).toBe(true)
})

test('a bulk action only reaches the ticked rows on screen that it fits', () => {
  const unpaid = candidate({ name: 'A', status: 'belum_bayar', feePaidAt: null })
  const set = candidate({ name: 'B', status: 'wisuda' })
  // Ticked under another chip, so no longer on screen
  const hidden = candidate({ name: 'H', status: 'belum_bayar', feePaidAt: null })
  const onScreen = [unpaid, set]
  const picked = new Set([unpaid.id, set.id, hidden.id])
  const names = (rows: Candidate[]) => rows.map((c) => c.name)
  expect(names(actionTargets(onScreen, picked, 'tandai_bayar'))).toEqual(['A'])
  expect(names(actionTargets(onScreen, picked, 'tandai_belum_bayar'))).toEqual([])
  expect(names(actionTargets(onScreen, picked, 'tetapkan_wisuda'))).toEqual(['A'])
  expect(names(actionTargets(onScreen, picked, 'tidak_ikut'))).toEqual(['A', 'B'])
  expect(names(actionTargets(onScreen, picked, 'batalkan_wisuda'))).toEqual(['B'])
  expect(names(actionTargets(onScreen, picked, 'batalkan_tidak_ikut'))).toEqual([])
})

test('Tidak ikut is offered for one student only where it fits', () => {
  const statuses = ['belum_bayar', 'sudah_bayar', 'wisuda', 'tidak_ikut', 'menunggu', 'sudah_diwisuda'] as const
  expect(statuses.filter((status) => actionFits('tidak_ikut', candidate({ name: status, status })))).toEqual(['belum_bayar', 'sudah_bayar', 'wisuda'])
})

test('status wisuda reads in four words; the chips still tell paid from unpaid, and say they count only Bisa wisuda', () => {
  expect(Object.values(GRADUATION_STATUS_LABELS)).toEqual(['Bisa wisuda', 'Bisa wisuda', 'Wisuda', 'Tidak ikut', 'Wisuda', 'Bisa wisuda', 'Keluar wisuda'])
  expect([STAGE_CHIP_LABELS.belum_bayar, STAGE_CHIP_LABELS.sudah_bayar]).toEqual(['Bisa wisuda, belum bayar', 'Bisa wisuda, sudah bayar'])
})
