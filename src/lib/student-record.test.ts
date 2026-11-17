import { expect, test } from 'vitest'
import type { Student } from '@/features/students/student-table'
import { formatRupiah, formatTanggal, formatTanggalWita } from './format'
import { levelsLabel, recordSteps } from './student-record'

const base = { status: 'training', statusSince: '2026-02-02', statusReason: null, totalFee: 20_000_000, paidAmount: 20_000_000, outstandingBalance: 0, graduation: null, alumni: null, magang: { state: 'sedang' } } as unknown as Student

test('a finished student reads: Lulus, Wisuda in their gelombang, working on land', () => {
  const [kuliah, wisuda, alumni] = recordSteps({
    ...base, status: 'lulus', statusSince: '2026-10-14',
    graduation: { wisudaStatus: 'wisuda', roundName: 'Gelombang 2', ceremonyAt: '2026-12-12T02:00:00.000Z', feePaid: true, reason: null, skipped: [{ roundName: 'Gelombang 1', reason: 'Kerja di luar daerah' }] },
    alumni: { status: 'landbase', since: '2027-01-05', workplace: 'The Mulia Resort' },
  } as unknown as Student)
  expect(kuliah).toMatchObject({ title: 'Perkuliahan', started: true, status: 'Lulus', date: formatTanggal('2026-10-14'), lines: [], checklist: [] })
  expect(wisuda).toMatchObject({ title: 'Wisuda', started: true, status: 'Wisuda', date: formatTanggalWita('2026-12-12T02:00:00.000Z'), lines: ['Gelombang 2', 'Tidak ikut di Gelombang 1: Kerja di luar daerah'] })
  expect(alumni).toMatchObject({ title: 'Alumni', started: true, status: 'Landbase', date: `sejak ${formatTanggal('2027-01-05')}`, lines: ['The Mulia Resort'] })
})

test('a student in training shows what comes next and why it has not started', () => {
  const [kuliah, wisuda, alumni] = recordSteps(base)
  expect(kuliah).toMatchObject({ status: 'Training', date: `sejak ${formatTanggal('2026-02-02')}`, lines: [], checklist: [{ key: 'magang', state: 'met' }, { key: 'biaya', state: 'met' }, { key: 'laporan', state: 'open' }] })
  expect(wisuda).toMatchObject({ started: false, status: undefined, lines: ['Belum — dimulai setelah Lulus'] })
  expect(alumni).toMatchObject({ started: false, lines: ['Belum — dimulai setelah Lulus'] })
})

test('each wisuda status has its own lines, and unknown dates are left out', () => {
  const w = (g: object) => recordSteps({ ...base, status: 'lulus', statusSince: null, graduation: { roundName: null, ceremonyAt: null, feePaid: false, reason: null, skipped: [], ...g } } as unknown as Student)
  expect(w({ wisudaStatus: 'bisa_wisuda' })[0].date).toBeUndefined() // imported or old data
  expect(w({ wisudaStatus: 'bisa_wisuda' })[1].lines).toEqual(['Menunggu gelombang berikutnya', 'Biaya wisuda belum dibayar'])
  expect(w({ wisudaStatus: 'bisa_wisuda', roundName: 'Gelombang 3', feePaid: true })[1].lines).toEqual(['Gelombang 3', 'Biaya wisuda sudah dibayar'])
  expect(w({ wisudaStatus: 'wisuda', roundName: 'Gelombang 3' })[1].lines).toEqual(['Gelombang 3', 'Tanggal upacara menyusul'])
  expect(w({ wisudaStatus: 'tidak_ikut', roundName: 'Gelombang 3', reason: 'Sakit' })[1].lines).toEqual(['Gelombang 3', 'Sakit'])
  expect(w({ wisudaStatus: 'keluar_wisuda', reason: 'Tidak akan ikut' })[1].lines).toEqual(['Tidak akan ikut'])
  expect(w({ wisudaStatus: 'keluar_wisuda', reason: 'Tidak akan ikut', feePaid: true })[1].lines).toEqual(['Tidak akan ikut', 'Biaya wisuda sudah dibayar'])
  expect(recordSteps({ ...base, status: 'lulus' })[1].lines).toEqual(['Tidak ada data wisuda']) // Lulus from before this change
  expect(recordSteps({ ...base, status: 'cuti' })[0]).toMatchObject({ lines: [], checklist: [] }) // no checklist while Cuti or Keluar
  expect(recordSteps({ ...base, status: 'naik_program' })[0].checklist).toEqual([]) // a closed entry has nothing left to meet
  expect(recordSteps({ ...base, status: 'keluar', statusReason: 'Pindah kampus' })[0].lines).toEqual(['Pindah kampus'])
})

const items = (s: object) => recordSteps({ ...base, ...s } as unknown as Student)[0].checklist
test('Syarat lulus shows only while In house or Training', () => {
  for (const status of ['lulus', 'cuti', 'keluar', 'naik_program']) expect(items({ status }), status).toEqual([])
})
test('In house: unmet items are open, each with its next step', () => {
  expect(items({ status: 'in_house', magang: { state: 'belum' }, outstandingBalance: 500_000 })).toEqual([
    { key: 'magang', label: 'Magang', state: 'open', next: 'mulai di kartu Magang' },
    { key: 'biaya', label: 'Biaya kuliah lunas', state: 'open', next: `sisa ${formatRupiah(500_000)}` },
    { key: 'laporan', label: 'Laporan akhir', state: 'open', next: 'diunggah setelah magang' },
  ])
  expect(items({ status: 'in_house', totalFee: null, paidAmount: 100, outstandingBalance: null })![1]).toMatchObject({ state: 'open', next: 'Total bayar belum diisi di kasir' })
  expect(items({ status: 'in_house', totalFee: null, paidAmount: null, outstandingBalance: null })![1]).toMatchObject({ state: 'open', next: 'Data pembayaran tidak ada di kasir' })
})
test('Overpaid (negative sisa) meets Biaya kuliah lunas', () => {
  expect(items({ status: 'training', outstandingBalance: -500 })![1]).toEqual({ key: 'biaya', label: 'Biaya kuliah lunas', state: 'met' })
})
test('Training: only an unpaid Biaya kuliah lunas blocks, Laporan akhir is the next step itself', () => {
  expect(items({ status: 'training', outstandingBalance: 500_000 })).toEqual([
    { key: 'magang', label: 'Magang · sedang berjalan', state: 'met' },
    { key: 'biaya', label: 'Biaya kuliah lunas', state: 'blocking', next: `sisa ${formatRupiah(500_000)}` },
    { key: 'laporan', label: 'Laporan akhir', state: 'open' },
  ])
  expect(items({ status: 'training' })!.some((i) => i.state === 'blocking')).toBe(false)
})
test('an Alumni step not started says why, unless the student is already Lulus', () => {
  expect(recordSteps({ ...base, status: 'in_house' })[2].lines).toEqual(['Belum — dimulai setelah Lulus'])
  expect(recordSteps({ ...base, status: 'lulus' })[2].lines).toEqual(['Belum'])
})
test('levelsLabel names the programs a person holds', () => {
  expect(levelsLabel(['d1'])).toBe('D1')
  expect(levelsLabel(['d1', 'd2'])).toBe('D1 dan D2')
  expect(levelsLabel(['d1', 'd2', 'd3'])).toBe('D1, D2 dan D3')
})

test('magang syarat met for a returned In house student', () => {
  expect(items({ status: 'in_house', magang: { state: 'menunggu_laporan' } })![0]).toEqual({ key: 'magang', label: 'Magang', state: 'met' })
})
test('magang syarat open for a fresh In house student', () => {
  expect(items({ status: 'in_house', magang: { state: 'belum' } })![0]).toMatchObject({ key: 'magang', state: 'open', next: 'mulai di kartu Magang' })
})
test('Menunggu laporan is ready for the laporan like Training: unpaid biaya blocks, the laporan has no other step', () => {
  expect(items({ status: 'in_house', magang: { state: 'menunggu_laporan' }, outstandingBalance: 500_000 })).toEqual([
    { key: 'magang', label: 'Magang', state: 'met' },
    { key: 'biaya', label: 'Biaya kuliah lunas', state: 'blocking', next: `sisa ${formatRupiah(500_000)}` },
    { key: 'laporan', label: 'Laporan akhir', state: 'open' },
  ])
  expect(items({ status: 'in_house', magang: { state: 'menunggu_laporan' } })!.some((i) => i.state === 'blocking')).toBe(false)
})
