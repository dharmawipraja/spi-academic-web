import { expect, test } from 'vitest'
import { formatTanggal } from './format'
import { dateError, examNilaiText, afterUndoTugasAkhir, nilaiPassed, kasirText, lamaText, magangColumn, MAGANG_LISTS, moveMinDate, namesLine, searchForList } from './magang'

test('lamaText: a dash for an unknown Mulai, weeks under a month, then whole months', () => {
  expect(lamaText(null, '2026-11-17')).toBe('–')
  expect(lamaText('2026-11-17', '2026-11-17')).toBe('< 1 mgg')
  expect(lamaText('2026-11-14', '2026-11-17')).toBe('< 1 mgg')
  expect(lamaText('2026-10-27', '2026-11-17')).toBe('3 mgg')
  expect(lamaText('2026-03-03', '2026-11-17')).toBe('8 bln')
})

test('lamaText counts calendar months between the two days', () => {
  expect(lamaText('2026-10-17', '2026-11-17')).toBe('1 bln')
  expect(lamaText('2026-10-18', '2026-11-17')).toBe('4 mgg')
  expect(lamaText('2025-11-17', '2026-11-17')).toBe('12 bln')
})

test('the five lists, in the words staff see', () => {
  expect(MAGANG_LISTS.map((l) => l.label)).toEqual(['Belum magang', 'Sedang magang', 'Menunggu laporan', 'Tugas akhir', 'Laporan diterima'])
})

test('dateError: filled, from 2000 on, not after today WITA', () => {
  expect(dateError('', '2026-11-17')).toBe('Isi tanggalnya.')
  expect(dateError('1999-12-31', '2026-11-17')).toBe('Tanggal paling awal 1 Januari 2000; periksa tahunnya.')
  expect(dateError('2026-11-18', '2026-11-17')).toBe('Tanggal tidak boleh melewati hari ini.')
  expect(dateError('2026-11-17', '2026-11-17')).toBeUndefined()
})

test('dateError with a first allowed day refuses an earlier one', () => {
  expect(dateError('2026-11-10', '2026-11-17', '2026-11-11')).toBe(`Tanggal paling awal ${formatTanggal('2026-11-11')}.`)
  expect(dateError('2026-11-11', '2026-11-17', '2026-11-11')).toBeUndefined()
  expect(dateError('', '2026-11-17', '2026-11-11')).toBe('Isi tanggalnya.')
})

test('moveMinDate: the day after the current place began, across month and year ends; nothing when unknown', () => {
  expect(moveMinDate('2026-11-10')).toBe('2026-11-11')
  expect(moveMinDate('2026-11-30')).toBe('2026-12-01')
  expect(moveMinDate('2026-12-31')).toBe('2027-01-01')
  expect(moveMinDate('2028-02-28')).toBe('2028-02-29')
  expect(moveMinDate(null)).toBeUndefined()
})

test('magangColumn: the place while Training, "Kembali · place" once it ended Kembali, else nothing', () => {
  const m = (endedAs: 'kembali' | 'berhenti' | null) => ({ endedAs })
  expect(magangColumn('training', m(null), 'Hotel A')).toBe('Hotel A')
  expect(magangColumn('in_house', m('kembali'), 'Hotel A')).toBe('Kembali · Hotel A')
  expect(magangColumn('lulus', m('kembali'), 'Hotel A')).toBe('Kembali · Hotel A')
  expect(magangColumn('in_house', m(null), 'Hotel A')).toBeNull()
  expect(magangColumn('in_house', m('kembali'), undefined)).toBeNull()
  // Berhenti doesn't count as a magang done (spec §4): Cuti, Keluar, or back In house from Cuti
  expect(magangColumn('cuti', m('berhenti'), 'Hotel A')).toBeNull()
  expect(magangColumn('keluar', m('berhenti'), 'Hotel A')).toBeNull()
  expect(magangColumn('in_house', m('berhenti'), 'Hotel A')).toBeNull()
})

test('magangColumn: laporan in reads "Laporan diterima", with or without a place', () => {
  expect(magangColumn('in_house', { endedAs: 'kembali', state: 'menunggu_lunas' }, 'Hotel A')).toBe('Laporan diterima')
  expect(magangColumn('in_house', { endedAs: 'kembali', state: 'menunggu_laporan' }, 'Hotel A')).toBe('Kembali · Hotel A')
  expect(magangColumn('in_house', { endedAs: 'kembali', state: 'menunggu_lunas' }, undefined)).toBe('Laporan diterima')
  // D3 between the laporan and its tugas akhir reads as its Magang list does
  expect(magangColumn('in_house', { endedAs: 'kembali', state: 'tugas_akhir' }, 'Hotel A')).toBe('Tugas akhir')
})

test('the confirm names the first five and counts the rest', () => {
  expect(namesLine(['Ayu', 'Budi', 'Citra', 'Dewi', 'Eka', 'Fajar', 'Gita', 'Hadi'])).toBe('Ayu, Budi, Citra, Dewi, Eka +3 lainnya')
  expect(namesLine(['Ayu', 'Budi'])).toBe('Ayu, Budi')
  // Ticked rows on other pages are counted though their names are not known
  expect(namesLine(['Ayu', 'Budi'], 10)).toBe('Ayu, Budi +8 lainnya')
})

test('kasirText: the WITA time the kasir data was read, as HH.mm; nothing when never read', () => {
  expect(kasirText('2026-11-18T06:05:00Z')).toBe('Data kasir 14.05')
  expect(kasirText(null)).toBe('')
})

test('changing the list clears the filters that do not apply to it', () => {
  const s = { q: 'ayu', supervisor: ['x'], lama6: true, kelas: ['k'] }
  expect(searchForList(s, 'belum')).toEqual({ q: 'ayu', kelas: ['k'] })
  expect(searchForList(s, 'menunggu_laporan')).toEqual({ q: 'ayu', kelas: ['k'] })
  expect(searchForList(s, 'menunggu_lunas')).toEqual({ q: 'ayu', kelas: ['k'] })
  expect(searchForList(s, 'sedang')).toEqual(s)
  // Nilai is about a student back from magang: kept on the two lists after Kembali only
  const n = { q: 'ayu', nilai: ['gagal'] }
  expect(searchForList(n, 'menunggu_laporan')).toEqual(n)
  expect(searchForList(n, 'menunggu_lunas')).toEqual(n)
  expect(searchForList(n, 'sedang')).toEqual({ q: 'ayu' })
  expect(searchForList(n, 'belum')).toEqual({ q: 'ayu' })
})

test('nilaiPassed: any nilai above 0 passes, 0 and a missing one do not', () => {
  expect(nilaiPassed(0)).toBe(false)
  expect(nilaiPassed(0.01)).toBe(true)
  expect(nilaiPassed(null)).toBe(false)
})

test('examNilaiText: the average of the three dosen, else how many are in; no tugas akhir row yet is none', () => {
  expect(examNilaiText({ average: 76.33, done: 3 })).toBe('76,33')
  expect(examNilaiText({ average: 0, done: 3 })).toBe('0')
  expect(examNilaiText({ average: null, done: 2 })).toBe('2 dari 3 dosen')
  expect(examNilaiText(null)).toBe('0 dari 3 dosen')
})

test('afterUndoTugasAkhir says where the student goes: Tugas akhir once the ujian laporan magang passed, else Laporan diterima (SAK-37)', () => {
  expect(afterUndoTugasAkhir('Ayu', 78)).toBe('Ayu kembali ke daftar Tugas akhir.')
  for (const average of [null, 0]) expect(afterUndoTugasAkhir('Ayu', average)).toBe('Ayu tetap di daftar Laporan diterima sampai nilai ujian laporan magangnya lulus, lalu masuk daftar Tugas akhir.')
})
