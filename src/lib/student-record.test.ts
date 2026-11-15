import { expect, test } from 'vitest'
import type { Student } from '@/features/students/student-table'
import { formatTanggal, formatTanggalWita } from './format'
import { recordSteps } from './student-record'

const base = { status: 'training', statusSince: '2026-02-02', statusReason: null, totalFee: 20_000_000, outstandingBalance: 0, graduation: null, alumni: null } as unknown as Student

test('a finished student reads: Lulus, Wisuda in their gelombang, working on land', () => {
  const [kuliah, wisuda, alumni] = recordSteps({
    ...base, status: 'lulus', statusSince: '2026-10-14',
    graduation: { wisudaStatus: 'wisuda', roundName: 'Gelombang 2', ceremonyAt: '2026-12-12T02:00:00.000Z', feePaid: true, reason: null, skipped: [{ roundName: 'Gelombang 1', reason: 'Kerja di luar daerah' }] },
    alumni: { status: 'landbase', since: '2027-01-05', workplace: 'The Mulia Resort' },
  } as unknown as Student)
  expect(kuliah).toMatchObject({ title: 'Perkuliahan', started: true, status: 'Lulus', date: formatTanggal('2026-10-14'), lines: [], checklist: [{ label: 'Magang', met: true }, { label: 'Biaya kuliah lunas', met: true }, { label: 'Laporan akhir', met: true }] })
  expect(wisuda).toMatchObject({ title: 'Wisuda', started: true, status: 'Wisuda', date: formatTanggalWita('2026-12-12T02:00:00.000Z'), lines: ['Gelombang 2', 'Tidak ikut di Gelombang 1: Kerja di luar daerah'] })
  expect(alumni).toMatchObject({ title: 'Alumni', started: true, status: 'Landbase', date: `sejak ${formatTanggal('2027-01-05')}`, lines: ['The Mulia Resort'] })
})

test('a student in training shows what comes next and why it has not started', () => {
  const [kuliah, wisuda, alumni] = recordSteps(base)
  expect(kuliah).toMatchObject({ status: 'Training', date: `sejak ${formatTanggal('2026-02-02')}`, lines: [], checklist: [{ label: 'Magang', met: true }, { label: 'Biaya kuliah lunas', met: true }, { label: 'Laporan akhir', met: false }] })
  expect(wisuda).toMatchObject({ started: false, status: undefined, lines: ['Belum — dimulai setelah Lulus'] })
  expect(alumni).toMatchObject({ started: false, lines: ['Belum'] })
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
  // In house, still owing or with Total bayar belum diisi: neither syarat is met yet
  for (const pay of [{ outstandingBalance: 500_000 }, { totalFee: null, outstandingBalance: null }]) {
    expect(recordSteps({ ...base, status: 'in_house', ...pay } as unknown as Student)[0].checklist).toEqual([{ label: 'Magang', met: false }, { label: 'Biaya kuliah lunas', met: false }, { label: 'Laporan akhir', met: false }])
  }
})
