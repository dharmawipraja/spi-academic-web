import { expect, test } from 'vitest'
import type { Student } from '@/features/students/student-table'
import { formatRupiah, formatTanggal } from './format'
import { levelsLabel, periodLine, recordSteps, syaratLulus, wisudaActions } from './student-record'

const base = { status: 'training', statusSince: '2026-02-02', statusReason: null, totalFee: 20_000_000, paidAmount: 20_000_000, outstandingBalance: 0, graduation: null, alumni: null, magang: { state: 'sedang' } } as unknown as Student

test('a finished student reads: Lulus, Terdaftar in their gelombang, working on land', () => {
  const [kuliah, wisuda, alumni] = recordSteps({
    ...base, status: 'lulus', statusSince: '2026-10-14',
    graduation: { word: 'terdaftar', roundName: 'Gelombang 2', feePaid: true },
    alumni: { status: 'landbase', since: '2027-01-05', workplace: 'The Mulia Resort' },
  } as unknown as Student)
  expect(kuliah).toMatchObject({ title: 'Perkuliahan', started: true, status: 'Lulus', date: formatTanggal('2026-10-14'), lines: [], checklist: [] })
  expect(wisuda).toMatchObject({ title: 'Wisuda', started: true, status: 'Terdaftar', lines: ['Gelombang 2'], checklist: [{ key: 'laporan' }, { key: 'biaya_wisuda', mark: 'done' }, { key: 'biaya_kuliah' }] })
  expect(alumni).toMatchObject({ title: 'Alumni', started: true, status: 'Landbase', date: `sejak ${formatTanggal('2027-01-05')}`, lines: ['The Mulia Resort'] })
})

test('a student in training shows what comes next and why it has not started', () => {
  const [kuliah, wisuda, alumni] = recordSteps(base)
  expect(kuliah).toMatchObject({ status: 'Training', date: `sejak ${formatTanggal('2026-02-02')}`, lines: [], checklist: [{ key: 'magang', mark: 'running' }, { key: 'biaya_kuliah', mark: 'done' }, { key: 'laporan', mark: 'todo' }] })
  expect(wisuda).toMatchObject({ started: false, status: undefined, lines: ['Belum — dimulai setelah Lulus'] })
  expect(alumni).toMatchObject({ started: false, lines: ['Belum — dimulai setelah Lulus'] })
})

test('each wisuda word shows in its own words, and unknown dates are left out', () => {
  const w = (g: object) => recordSteps({ ...base, status: 'lulus', statusSince: null, graduation: { roundName: null, feePaid: false, ...g } } as unknown as Student)
  expect(w({ word: 'belum_bayar' })[0].date).toBeUndefined() // imported
  expect(w({ word: 'belum_bayar' })[1]).toMatchObject({ status: 'Belum bayar', lines: [], checklist: [{ key: 'laporan' }, { key: 'biaya_wisuda', mark: 'todo', text: 'Biaya wisuda belum dibayar' }, { key: 'biaya_kuliah' }] })
  expect(w({ word: 'belum_lunas', roundName: 'Gelombang 3', feePaid: true })[1]).toMatchObject({ status: 'Biaya kuliah belum lunas', lines: ['Gelombang 3'] })
  expect(w({ word: 'menunggu', waitingBecause: 'lulus_setelah_tutup' })[1]).toMatchObject({ status: 'Menunggu gelombang berikutnya', lines: ['Lulus setelah Pendaftaran tutup'] })
  expect(w({ word: 'batal', feePaid: true })[1]).toMatchObject({ status: 'Batal wisuda', lines: [] })
  // The why is shown: the waiting sentence is the staff panel's (waitingText), and the Tidak ikut and Batal reasons are named
  expect(w({ word: 'menunggu', roundName: 'Gelombang 2', lastRoundName: 'Gelombang 2', waitingBecause: 'tidak_ikut', reason: 'Sakit' })[1]).toMatchObject({ lines: ['Tidak ikut Gelombang 2 (Sakit)'] })
  expect(w({ word: 'menunggu', roundName: 'Gelombang 2', lastRoundName: 'Gelombang 2', waitingBecause: 'tidak_hadir' })[1]).toMatchObject({ lines: ['Tidak hadir di Gelombang 2'] })
  expect(w({ word: 'tidak_ikut', roundName: 'Gelombang 3', reason: 'Kerja' })[1]).toMatchObject({ lines: ['Gelombang 3', 'Alasan: Kerja'] })
  expect(w({ word: 'batal', batalReason: 'Laporan salah orang' })[1]).toMatchObject({ lines: ['Alasan: Laporan salah orang'] })
    expect(recordSteps({ ...base, status: 'cuti' })[0]).toMatchObject({ lines: [], checklist: [] }) // no checklist while Cuti or Keluar
  expect(recordSteps({ ...base, status: 'naik_program' })[0].checklist).toEqual([]) // a closed entry has nothing left to meet
  expect(recordSteps({ ...base, status: 'keluar', statusReason: 'Pindah kampus' })[0].lines).toEqual(['Pindah kampus'])
})

const items = (s: object) => recordSteps({ ...base, ...s } as unknown as Student)[0].checklist
test('Syarat lulus shows only while In house or Training', () => {
  for (const status of ['lulus', 'cuti', 'keluar', 'naik_program']) expect(items({ status }), status).toEqual([])
  expect(items({ status: 'in_house' })).toHaveLength(3)
})
test('In house with no magang: each unmet line is todo', () => {
  expect(items({ status: 'in_house', magang: { state: 'belum', laporan: null }, outstandingBalance: 500_000 })!.map((i) => `${i.key}:${i.mark}`)).toEqual(['magang:todo', 'biaya_kuliah:todo', 'laporan:todo'])
  expect(items({ status: 'in_house', totalFee: null, paidAmount: 100, outstandingBalance: null, magang: { state: 'belum', laporan: null } })![1].text).toBe('Biaya kuliah · total bayar belum diisi di kasir')
  expect(items({ status: 'in_house', totalFee: null, paidAmount: null, outstandingBalance: null, magang: { state: 'belum', laporan: null } })![1].text).toBe('Biaya kuliah · data pembayaran tidak ada di kasir')
})
test('Overpaid (negative sisa) meets Biaya kuliah lunas', () => {
  expect(items({ status: 'training', outstandingBalance: -500 })![1]).toMatchObject({ mark: 'done' })
})
test('a returned student has no tick for the magang until the laporan is in', () => {
  const rows = items({ status: 'in_house', magang: { state: 'menunggu_laporan', laporan: null, endedOn: '2026-11-03' } })!
  expect(rows.map((i) => `${i.key}:${i.mark}`)).toEqual(['magang:running', 'biaya_kuliah:done', 'laporan:todo'])
  expect(rows[0].text).toBe(`Kembali ${formatTanggal('2026-11-03')} · menunggu laporan akhir`)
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

const syarat = (s: object) => syaratLulus({ ...base, ...s } as unknown as Student)
test('syaratLulus shows a running dot, not a tick, while Sedang magang', () => {
  const [magang] = syarat({ status: 'training', magang: { state: 'sedang', laporan: null }, ojtPartner: { id: 'p', name: 'Hotel A' } })
  expect(magang).toEqual({ key: 'magang', mark: 'running', text: 'Sedang magang di Hotel A' })
})
test('syaratLulus ticks the magang once the laporan is in', () => {
  const rows = syarat({ status: 'in_house', magang: { state: 'menunggu_lunas', laporan: { name: 'l.pdf', url: 'u', receivedOn: '2026-11-10' } }, outstandingBalance: 500_000 })
  expect(rows[0]).toMatchObject({ key: 'magang', mark: 'done' })
  expect(rows[2]).toEqual({ key: 'laporan', mark: 'done', text: `Laporan akhir diterima ${formatTanggal('2026-11-10')}` })
})
test('syaratLulus shows the sisa for biaya kuliah', () => {
  expect(syarat({ outstandingBalance: 500_000 })[1]).toEqual({ key: 'biaya_kuliah', mark: 'todo', text: `Biaya kuliah belum lunas · sisa ${formatRupiah(500_000)}` })
  expect(syarat({ outstandingBalance: 0 })[1]).toEqual({ key: 'biaya_kuliah', mark: 'done', text: 'Biaya kuliah lunas' })
})

test('a Riwayat status line says the status, the day, the reason and who recorded it', () => {
  expect(periodLine({ status: 'cuti', startedOn: '2026-03-03', reason: 'sakit', by: 'Bu Ayu' })).toBe(`Cuti · ${formatTanggal('2026-03-03')} · alasan: sakit · dicatat Bu Ayu`)
  expect(periodLine({ status: 'in_house', startedOn: null, reason: null, by: null })).toBe('In house · tanggal belum diketahui')
})
test('each wisuda word offers the actions that fit it', () => {
  const a = (word: string, feePaid = false) => wisudaActions({ word, feePaid } as Parameters<typeof wisudaActions>[0])
  expect(a('belum_bayar')).toEqual(['tandai_bayar', 'tidak_ikut', 'batal'])
  expect(a('terdaftar', true)).toEqual(['hapus_tanda_bayar', 'tidak_ikut', 'batal'])
  expect(a('tidak_ikut')).toEqual(['tandai_bayar', 'ikutkan_gelombang', 'batal'])
  expect(a('menunggu', true)).toEqual(['hapus_tanda_bayar', 'batal']) // a waiting student's tick can only be removed
  expect(a('menunggu')).toEqual(['batal'])
  expect(a('batal', true)).toEqual(['hapus_tanda_bayar', 'ikutkan_wisuda'])
  expect(a('sudah_diwisuda', true)).toEqual([])
})
