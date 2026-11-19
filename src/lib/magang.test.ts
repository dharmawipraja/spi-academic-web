import { expect, test } from 'vitest'
import { formatTanggal } from './format'
import { dateError, kasirText, lamaText, magangCardRules, magangColumn, MAGANG_LISTS, moveMinDate, namesLine, searchForList } from './magang'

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

test('the four lists, in the words staff see', () => {
  expect(MAGANG_LISTS.map((l) => l.label)).toEqual(['Belum magang', 'Sedang magang', 'Menunggu laporan', 'Menunggu lunas'])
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

test('magangColumn: laporan in but not lunas reads "Menunggu lunas", with or without a place', () => {
  expect(magangColumn('in_house', { endedAs: 'kembali', state: 'menunggu_lunas' }, 'Hotel A')).toBe('Menunggu lunas')
  expect(magangColumn('in_house', { endedAs: 'kembali', state: 'menunggu_laporan' }, 'Hotel A')).toBe('Kembali · Hotel A')
  expect(magangColumn('in_house', { endedAs: 'kembali', state: 'menunggu_lunas' }, undefined)).toBe('Menunggu lunas')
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
})

test('magangCardRules: Perbaiki only before Lulus or Naik program; why a magang stopped; when it can start again', () => {
  type H = Parameters<typeof magangCardRules>[1]
  type P = Parameters<typeof magangCardRules>[2]
  const stopped = [{ endedAs: 'berhenti', endedOn: '2026-09-01' }] as unknown as H
  const running = [{ endedAs: null, endedOn: null }] as unknown as H
  const cuti = [{ status: 'cuti', startedOn: '2026-09-01' }, { status: 'training', startedOn: '2026-08-01' }] as unknown as P

  expect(magangCardRules('training', running, []).fixable).toBe(true)
  expect(magangCardRules('lulus', running, []).fixable).toBe(false)
  expect(magangCardRules('naik_program', running, []).fixable).toBe(false)

  // The Cuti or Keluar that stopped it began on its last day; one on another day is not the reason
  expect(magangCardRules('cuti', stopped, cuti)).toMatchObject({ berhenti: 'cuti', again: false })
  expect(magangCardRules('cuti', stopped, [{ status: 'cuti', startedOn: '2026-09-02' }] as unknown as P).berhenti).toBeUndefined()
  // Back In house after a Berhenti: a new magang may start
  expect(magangCardRules('in_house', stopped, cuti)).toMatchObject({ berhenti: 'cuti', again: true })
  // A running magang has neither
  expect(magangCardRules('training', running, cuti)).toMatchObject({ berhenti: undefined, again: false })
  expect(magangCardRules('in_house', [], [])).toMatchObject({ berhenti: undefined, again: false })
})
