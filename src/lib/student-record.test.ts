import { expect, test } from 'vitest'
import type { components } from '@/lib/api/schema'
import { formatRupiah, formatTanggal } from './format'
import { levelsLabel, magangStatusLine, periodLine, recordSteps, summaryLine, syaratLulus } from './student-record'

type Student = components['schemas']['StudentSummary']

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
  expect(kuliah).toMatchObject({ status: 'Magang', date: `sejak ${formatTanggal('2026-02-02')}`, lines: [], checklist: [{ key: 'magang', mark: 'running' }, { key: 'biaya_kuliah', mark: 'done' }, { key: 'laporan', mark: 'todo' }] })
  expect(wisuda).toMatchObject({ started: false, status: undefined, lines: ['Belum — dimulai setelah Lulus'] })
  expect(alumni).toMatchObject({ started: false, lines: ['Belum — dimulai setelah Lulus'] })
})

test('each wisuda word shows in its own words, and unknown dates are left out', () => {
  const w = (g: object) => recordSteps({ ...base, status: 'lulus', statusSince: null, graduation: { roundName: null, feePaid: false, ...g } } as unknown as Student)
  expect(w({ word: 'belum_bayar' })[0].date).toBeUndefined() // imported
  expect(w({ word: 'belum_bayar' })[1]).toMatchObject({ status: 'Belum bayar', lines: [], checklist: [{ key: 'laporan' }, { key: 'biaya_wisuda', mark: 'todo', text: 'Biaya wisuda belum dibayar' }, { key: 'biaya_kuliah' }] })
  expect(w({ word: 'belum_lunas', roundName: 'Gelombang 3', feePaid: true })[1]).toMatchObject({ status: 'Biaya kuliah belum lunas', lines: ['Gelombang 3'] })
  expect(w({ word: 'menunggu', waitingBecause: 'lulus_setelah_tutup' })[1]).toMatchObject({ status: 'Menunggu gelombang wisuda berikutnya', lines: ['Lulus setelah Pendaftaran tutup'] })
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
  expect(items({ status: 'in_house', totalFee: null, paidAmount: 100, outstandingBalance: null, magang: { state: 'belum', laporan: null } })![1]?.text).toBe('Biaya kuliah · total bayar belum diisi di kasir')
  expect(items({ status: 'in_house', totalFee: null, paidAmount: null, outstandingBalance: null, magang: { state: 'belum', laporan: null } })![1]?.text).toBe('Biaya kuliah · data pembayaran tidak ada di kasir')
})
test('with no Total bayar at kasir, the tick Lunas, dikonfirmasi keuangan meets Biaya kuliah lunas (SAK-111)', () => {
  const row = items({ status: 'in_house', totalFee: null, paidAmount: null, outstandingBalance: null, lunasConfirmedAt: '2026-12-13T02:00:00.000Z', magang: { state: 'belum', laporan: null } })![1]
  expect(row).toEqual({ key: 'biaya_kuliah', mark: 'done', text: 'Biaya kuliah lunas, dikonfirmasi keuangan' })
})
test('Overpaid (negative sisa) meets Biaya kuliah lunas', () => {
  expect(items({ status: 'training', outstandingBalance: -500 })![1]).toMatchObject({ mark: 'done' })
})
test('a returned student has no tick for the magang until the laporan is in', () => {
  const rows = items({ status: 'in_house', magang: { state: 'menunggu_laporan', laporan: null, endedOn: '2026-11-03' } })!
  expect(rows.map((i) => `${i.key}:${i.mark}`)).toEqual(['magang:running', 'biaya_kuliah:done', 'laporan:todo'])
  expect(rows[0]?.text).toBe(`Kembali ${formatTanggal('2026-11-03')} · menunggu laporan akhir`)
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
// An exam's nilai as the API gives it (SPI, 2026-12-05): the average of three dosen once all three are in, else how many are
const exam = (average: number | null, done = average === null ? 0 : 3) => ({ average, done })
test('syaratLulus lists the ujian laporan magang once back: the average of three dosen, how many are in, or failed with what follows', () => {
  const back = (ujianLaporan: object) => syarat({ status: 'in_house', outstandingBalance: 0, magang: { state: 'menunggu_lunas', endedAs: 'kembali', laporan: { name: 'l.pdf', url: 'u', receivedOn: '2026-11-10' }, ujianLaporan } }).slice(3)
  expect(back(exam(null))).toEqual([{ key: 'nilai_ujian_laporan', mark: 'todo', text: 'Nilai ujian laporan magang belum lengkap · 0 dari 3 dosen' }])
  expect(back(exam(null, 2))).toEqual([{ key: 'nilai_ujian_laporan', mark: 'todo', text: 'Nilai ujian laporan magang belum lengkap · 2 dari 3 dosen' }])
  expect(back(exam(76.33))).toEqual([{ key: 'nilai_ujian_laporan', mark: 'done', text: 'Nilai ujian laporan magang 76,33' }])
  expect(back(exam(0))).toEqual([{ key: 'nilai_ujian_laporan', mark: 'todo', text: 'Nilai ujian laporan magang 0, tidak lulus · laporan diperbaiki dan diuji lagi' }])
  // Still on magang: no nilai line yet
  expect(syarat({ status: 'training', magang: { state: 'sedang', endedAs: null, laporan: null, ujianLaporan: exam(null) } }).map((l) => l.key)).toEqual(['magang', 'biaya_kuliah', 'laporan'])
})
test('syaratLulus adds the mata kuliah line once back: the ones Luluskan stops at, or all passed', () => {
  const back = (courseGaps: unknown) => syarat({ status: 'in_house', outstandingBalance: 0, courseGaps, magang: { state: 'menunggu_lunas', endedAs: 'kembali', laporan: { name: 'l.pdf', url: 'u', receivedOn: '2026-11-10' }, ujianLaporan: exam(80) } }).at(-1)
  expect(back([])).toEqual({ key: 'nilai_mata_kuliah', mark: 'done', text: 'Nilai mata kuliah lulus semua' })
  expect(back([{ code: 'MK101', name: 'A', final: null }, { code: 'MK102', name: 'B', final: 0 }])).toEqual({ key: 'nilai_mata_kuliah', mark: 'todo', text: 'Nilai mata kuliah belum lengkap atau 0: MK101 (belum diisi), MK102 (0)' })
  const five = ['MK1', 'MK2', 'MK3', 'MK4', 'MK5'].map((code) => ({ code, name: code, final: 0 }))
  expect(back(five)?.text).toBe('Nilai mata kuliah belum lengkap atau 0: MK1 (0), MK2 (0), MK3 (0) dan 2 lainnya')
  // Not on a list's answers (only one student's own): no line rather than a wrong tick
  expect(back(undefined)?.key).toBe('nilai_ujian_laporan')
})

test('syaratLulus for D3: the tugas akhir and its nilai once the laporan is in, and the kurikulum semesters not yet taken', () => {
  const laporan = { name: 'l.pdf', url: 'u', receivedOn: '2026-11-10' }
  const d3 = (tugasAkhir: object, o: object = {}) =>
    syarat({ status: 'in_house', level: 'd3', outstandingBalance: 0, courseGaps: [], kurikulumGaps: [], tugasAkhir: { document: null, nilai: null, ...tugasAkhir }, magang: { state: 'tugas_akhir', endedAs: 'kembali', laporan, ujianLaporan: exam(75) }, ...o }).slice(4)
  expect(d3({})).toEqual([{ key: 'tugas_akhir', mark: 'todo', text: 'Tugas akhir belum diunggah' }, { key: 'nilai_mata_kuliah', mark: 'done', text: 'Nilai mata kuliah lulus semua' }])
  const doc = { name: 't.pdf', url: 'u', receivedOn: '2027-06-01' }
  expect(d3({ document: doc }).slice(0, 2)).toEqual([
    { key: 'tugas_akhir', mark: 'done', text: `Tugas akhir diterima ${formatTanggal('2027-06-01')}` },
    { key: 'nilai_tugas_akhir', mark: 'todo', text: 'Nilai tugas akhir belum lengkap · 0 dari 3 dosen' },
  ])
  // A dosen picked but nothing saved yet comes as an exam with none done
  expect(d3({ document: doc, nilai: exam(null, 1) })[1]).toEqual({ key: 'nilai_tugas_akhir', mark: 'todo', text: 'Nilai tugas akhir belum lengkap · 1 dari 3 dosen' })
  expect(d3({ document: doc, nilai: exam(0) })[1]).toEqual({ key: 'nilai_tugas_akhir', mark: 'todo', text: 'Nilai tugas akhir 0, tidak lulus · tugas akhir diperbaiki dan diuji lagi' })
  expect(d3({ document: doc, nilai: exam(88.5) })[1]).toEqual({ key: 'nilai_tugas_akhir', mark: 'done', text: 'Nilai tugas akhir 88,5' })
  // The kurikulum semesters Luluskan would stop at, worded as its message
  expect(d3({}, { kurikulumGaps: [5] })[1]).toEqual({ key: 'kurikulum', mark: 'todo', text: 'Belum mengikuti perkuliahan semester 5' })
  expect(d3({}, { kurikulumGaps: [2, 3, 5] })[1]?.text).toBe('Belum mengikuti perkuliahan semester 2, 3 dan 5')
  // D1 and D2 have no tugas akhir line
  expect(syarat({ status: 'in_house', level: 'd2', outstandingBalance: 0, magang: { state: 'menunggu_lunas', endedAs: 'kembali', laporan, ujianLaporan: exam(75) } }).map((l) => l.key)).not.toContain('tugas_akhir')
})

test('syaratLulus shows the sisa for biaya kuliah', () => {
  expect(syarat({ outstandingBalance: 500_000 })[1]).toEqual({ key: 'biaya_kuliah', mark: 'todo', text: `Biaya kuliah belum lunas · sisa ${formatRupiah(500_000)}` })
  expect(syarat({ outstandingBalance: 0 })[1]).toEqual({ key: 'biaya_kuliah', mark: 'done', text: 'Biaya kuliah lunas' })
})

test('a Riwayat status line says the status, the day, the reason and who recorded it', () => {
  expect(periodLine({ status: 'cuti', startedOn: '2026-03-03', reason: 'sakit', by: 'Bu Ayu' })).toBe(`Cuti · ${formatTanggal('2026-03-03')} · alasan: sakit · dicatat Bu Ayu`)
  expect(periodLine({ status: 'in_house', startedOn: null, reason: null, by: null })).toBe('In house · tanggal belum diketahui')
})
test('the Magang card line when no magang is under way: back and waiting, laporan in and what is owed, why it stopped, done, or none yet', () => {
  type H = Parameters<typeof magangStatusLine>[1]
  type P = Parameters<typeof magangStatusLine>[2]
  const entry = (o: Record<string, unknown>) => ({ ...base, ...o, magang: { state: null, laporan: null, ujianLaporan: exam(null), ...(o.magang as object) } }) as unknown as Student
  const day = formatTanggal('2026-09-01')
  const back = [{ endedAs: 'kembali', endedOn: '2026-09-01' }] as unknown as H
  const stopped = [{ endedAs: 'berhenti', endedOn: '2026-09-01' }] as unknown as H
  const cuti = [{ status: 'cuti', startedOn: '2026-09-01' }, { status: 'training', startedOn: '2026-08-01' }] as unknown as P

  expect(magangStatusLine(entry({ status: 'in_house', magang: { state: 'menunggu_laporan' } }), back, [])).toBe(`Kembali ${day} · menunggu laporan akhir`)
  // A magang carried from a Lulus D2 is not in this entry's own history: its day comes with the summary (SAK-55)
  expect(magangStatusLine(entry({ status: 'in_house', magang: { state: 'menunggu_laporan', endedOn: '2026-09-01' } }), [], [])).toBe(`Kembali ${day} · menunggu laporan akhir`)
  expect(magangStatusLine(entry({ status: 'in_house', outstandingBalance: 500_000, magang: { state: 'menunggu_lunas', laporan: { receivedOn: '2026-09-05' } } }), back, [])).toBe(
    `Laporan diterima ${formatTanggal('2026-09-05')} · nilai ujian laporan magang 0 dari 3 dosen · biaya kuliah belum lunas · sisa ${formatRupiah(500_000)}`,
  )
  // What Luluskan still needs, in the order it checks: a failed nilai by its value; nothing left reads "siap diluluskan"
  expect(magangStatusLine(entry({ status: 'in_house', outstandingBalance: 0, totalFee: 1000, paidAmount: 1000, magang: { state: 'menunggu_lunas', laporan: { receivedOn: '2026-09-05' }, ujianLaporan: exam(0) } }), back, [])).toBe(
    `Laporan diterima ${formatTanggal('2026-09-05')} · nilai ujian laporan magang 0`,
  )
  expect(magangStatusLine(entry({ status: 'in_house', outstandingBalance: 0, totalFee: 1000, paidAmount: 1000, magang: { state: 'menunggu_lunas', laporan: { receivedOn: '2026-09-05' }, ujianLaporan: exam(null, 2) } }), back, [])).toBe(
    `Laporan diterima ${formatTanggal('2026-09-05')} · nilai ujian laporan magang 2 dari 3 dosen`,
  )
  expect(magangStatusLine(entry({ status: 'in_house', outstandingBalance: 0, totalFee: 1000, paidAmount: 1000, magang: { state: 'menunggu_lunas', laporan: { receivedOn: '2026-09-05' }, ujianLaporan: exam(78) } }), back, [])).toBe(
    `Laporan diterima ${formatTanggal('2026-09-05')} · siap diluluskan`,
  )
  // A mata kuliah Luluskan would stop at keeps it from siap diluluskan
  expect(magangStatusLine(entry({ status: 'in_house', outstandingBalance: 0, totalFee: 1000, paidAmount: 1000, courseGaps: [{ code: 'MK101', name: 'A', final: 0 }], magang: { state: 'menunggu_lunas', laporan: { receivedOn: '2026-09-05' }, ujianLaporan: exam(78) } }), back, [])).toBe(
    `Laporan diterima ${formatTanggal('2026-09-05')} · nilai mata kuliah MK101 (0)`,
  )
  // D3: the tugas akhir and the kurikulum semesters come after the ujian laporan magang, in Luluskan's order; its list reads the same line
  const paid = { status: 'in_house', level: 'd3', outstandingBalance: 0, totalFee: 1000, paidAmount: 1000 }
  const ta = (o: object) => ({ document: null, nilai: null, ...o })
  expect(magangStatusLine(entry({ ...paid, tugasAkhir: ta({}), kurikulumGaps: [5], courseGaps: [{ code: 'MK101', name: 'A', final: 0 }], magang: { state: 'tugas_akhir', laporan: { receivedOn: '2026-09-05' }, ujianLaporan: exam(78) } }), back, [])).toBe(
    `Laporan diterima ${formatTanggal('2026-09-05')} · tugas akhir belum diunggah · belum mengikuti perkuliahan semester 5 · nilai mata kuliah MK101 (0)`,
  )
  const inD3 = (score: number | null) => entry({ ...paid, tugasAkhir: ta({ document: { receivedOn: '2027-06-01' }, nilai: score === null ? null : exam(score) }), magang: { state: 'menunggu_lunas', laporan: { receivedOn: '2026-09-05' }, ujianLaporan: exam(78) } })
  expect(magangStatusLine(inD3(null), back, [])).toBe(`Laporan diterima ${formatTanggal('2026-09-05')} · nilai tugas akhir 0 dari 3 dosen`)
  expect(magangStatusLine(inD3(0), back, [])).toBe(`Laporan diterima ${formatTanggal('2026-09-05')} · nilai tugas akhir 0`)
  expect(magangStatusLine(inD3(70), back, [])).toBe(`Laporan diterima ${formatTanggal('2026-09-05')} · siap diluluskan`)
  // The Cuti or Keluar that stopped it began on its last day; one on another day is not the reason
  expect(magangStatusLine(entry({ status: 'cuti' }), stopped, cuti)).toBe(`Magang berhenti (Cuti) ${day}`)
  expect(magangStatusLine(entry({ status: 'cuti' }), stopped, [{ status: 'cuti', startedOn: '2026-09-02' }] as unknown as P)).toBe(`Magang berhenti ${day}`)
  // Back In house after a Berhenti: never "Belum magang" above a history that shows one
  expect(magangStatusLine(entry({ status: 'in_house', magang: { state: 'belum' } }), stopped, cuti)).toBe(`Magang berhenti (Cuti) ${day}`)
  expect(magangStatusLine(entry({ status: 'lulus', magang: { laporan: { receivedOn: '2026-09-05' } } }), back, [])).toBe(`Magang selesai · laporan diterima ${formatTanggal('2026-09-05')}`)
  expect(magangStatusLine(entry({ status: 'in_house', magang: { state: 'belum' } }), [], [])).toBe('Belum magang')
  expect(magangStatusLine(entry({ status: 'cuti' }), [], [])).toBe('Tidak sedang magang')
})

test('summaryLine says the student in one sentence for each status', () => {
  const t = summaryLine({ ...base, ojtPartner: { id: 'h', name: 'Hotel A' }, supervisor: { id: 'd', name: 'Bu Sari' }, magang: { state: 'sedang', placeSince: '2026-09-01' } } as unknown as Student, [], [])
  expect(t).toBe(`Sedang magang di Hotel A sejak ${formatTanggal('2026-09-01')}, pembimbing Bu Sari. Lulus lewat Luluskan, setelah laporan akhirnya diterima, semua nilainya lulus, semua semester kurikulumnya diikuti, dan biaya kuliahnya lunas.`)
  expect(summaryLine({ ...base, status: 'in_house', statusSince: '2026-08-01', cohort: { id: 'k', name: 'FBS1-26A' }, magang: { state: 'belum' } } as unknown as Student, [], [])).toBe(`In house sejak ${formatTanggal('2026-08-01')} · kelas FBS1-26A · Belum magang.`)
  expect(summaryLine({ ...base, status: 'cuti', statusSince: '2026-10-01', statusReason: 'Sakit' } as unknown as Student, [], [])).toBe(`Cuti sejak ${formatTanggal('2026-10-01')} (Sakit).`)
  expect(summaryLine({ ...base, status: 'lulus', statusSince: '2026-11-01', graduation: { word: 'terdaftar', roundName: 'Gelombang 1 · 2027' } } as unknown as Student, [], [])).toBe(`Lulus ${formatTanggal('2026-11-01')} · wisuda: Terdaftar (Gelombang 1 · 2027).`)
})

// The API counts a program the student went on from as lunas (tuitionLunas): one payment account per student, so a total
// raised for the next program shows there as owing
test('Wisuda: the biaya kuliah of a program the student went on from is met, whatever kasir says for the next one', () => {
  const biaya = (o: object) => recordSteps({ ...base, status: 'lulus', totalFee: 40_000_000, outstandingBalance: 20_000_000, graduation: { word: 'terdaftar', feePaid: true }, ...o } as unknown as Student)[1].checklist?.at(-1)
  expect(biaya({ hasLaterProgram: true })).toEqual({ key: 'biaya_kuliah', mark: 'done', text: 'Biaya kuliah lunas · sudah Lanjut program' })
  expect(biaya({ hasLaterProgram: false })).toMatchObject({ mark: 'todo' })
})
