import { expect, test } from 'vitest'
import { formatTanggal } from './format'
import { dateError, examNilaiText, afterUndoTugasAkhir, nilaiPassed, kasirText, periodFix, magangFixes, joinClauses, lamaText, luluskanAsks, magangColumn, MAGANG_LISTS, moveMinDate, namesLine, searchForList } from './magang'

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
  // Berhenti doesn't count as a magang done: Cuti, Keluar, or back In house from Cuti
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

// An imported first period may have no Sejak: its Alasan can be corrected without making the day up
test('periodFix: sends only what changed, and checks the day only when it changed', () => {
  const cuti = { status: 'cuti', startedOn: null, reason: 'Sakit' } as const
  expect(periodFix(cuti, '', 'Kerja')).toEqual({ body: { reason: 'Kerja' }, ok: true })
  expect(periodFix(cuti, '', ' Sakit ')).toEqual({ body: {}, ok: false })
  expect(periodFix(cuti, '', ' ')).toMatchObject({ ok: false })
  expect(periodFix(cuti, '2026-11-01', 'Sakit')).toEqual({ body: { startedOn: '2026-11-01' }, ok: true })
  const dated = { status: 'cuti', startedOn: '2026-10-01', reason: 'Sakit' } as const
  expect(periodFix(dated, '', 'Kerja')).toMatchObject({ ok: false })
  expect(periodFix(dated, '1999-01-01', 'Sakit')).toMatchObject({ ok: false })
  expect(periodFix({ status: 'in_house', startedOn: '2026-10-01', reason: null }, '2026-10-02', '')).toEqual({ body: { startedOn: '2026-10-02' }, ok: true })
})

// Perbaiki magang: what one Simpan sends, and in which order
const was = { partnerId: 'hotel-b', startedOn: '2026-10-10', supervisorId: 'sari', endedOn: '2026-10-20' }
const shown = { supervisor: true, end: true }
const sent = (from: typeof was, change: Partial<typeof was>, show = shown) => magangFixes(from, { ...from, ...change }, show).map((s) => [s.name, s.body])

test('magangFixes: only what changed is sent, the magang\'s own fields together', () => {
  expect(sent(was, {})).toEqual([])
  expect(sent(was, { partnerId: 'hotel-c' })).toEqual([['Tempat', { partnerId: 'hotel-c' }]])
  expect(sent(was, { supervisorId: 'budi' })).toEqual([['Dosen pembimbing', { supervisorId: 'budi' }]])
  expect(sent(was, { supervisorId: 'budi', endedOn: '2026-10-21' })).toEqual([['Tanggal kembali dan dosen pembimbing', { supervisorId: 'budi', endedOn: '2026-10-21' }]])
  // A field the form doesn't show is never sent, whatever it holds
  expect(sent(was, { supervisorId: 'budi', endedOn: '2026-10-21' }, { supervisor: false, end: false })).toEqual([])
  // An emptied day is a change, so the form checks it and refuses
  expect(sent(was, { startedOn: '', endedOn: '' })).toEqual([['Tanggal kembali', { endedOn: '' }], ['Tempat', { startedOn: '' }]])
  // An imported place with no day, left blank
  expect(sent({ ...was, startedOn: '' }, { partnerId: 'hotel-c' })).toEqual([['Tempat', { partnerId: 'hotel-c' }]])
})

// The API refuses a place that begins after the magang ended: which goes first depends on the way both move
test('magangFixes: the place goes first when the new end is before the day the place still has', () => {
  const order = (from: typeof was, startedOn: string, endedOn: string) => sent(from, { startedOn, endedOn }).map(([name]) => name)
  expect(order(was, '2026-09-10', '2026-09-20')).toEqual(['Tempat', 'Tanggal kembali']) // both earlier
  expect(order(was, '2026-11-10', '2026-11-20')).toEqual(['Tanggal kembali', 'Tempat']) // both later: the end makes room first
  expect(order(was, '2026-10-08', '2026-10-10')).toEqual(['Tanggal kembali', 'Tempat'])
  expect(order({ ...was, startedOn: '' }, '2026-09-10', '2026-09-20')).toEqual(['Tanggal kembali', 'Tempat']) // no day yet blocks nothing
})

test('magangFixes after a half save: a field put back is sent again, and the order follows the day the place has now', () => {
  // The end saved, the place was refused
  const end = { ...was, endedOn: '2026-10-25' }
  expect(sent(end, { startedOn: '2026-10-08', endedOn: '2026-10-20' })).toEqual([['Tanggal kembali', { endedOn: '2026-10-20' }], ['Tempat', { startedOn: '2026-10-08' }]])
  // The place saved, the end was refused
  const place = { ...was, startedOn: '2026-10-15' }
  expect(sent(place, { startedOn: '2026-10-11', endedOn: '2026-10-12' }).map(([name]) => name)).toEqual(['Tempat', 'Tanggal kembali'])
})

test('luluskanAsks: every condition of the API\'s Luluskan, in its order; the tugas akhir only for D3', () => {
  // A list of several programs: D3's own condition says whose it is
  expect(joinClauses(luluskanAsks('staff'))).toBe(
    'nilai ujian laporan magangnya (rata-rata ketiga dosen) lebih dari 0, untuk D3 juga tugas akhirnya diterima dengan nilai lebih dari 0, setiap semester kurikulumnya sudah diikuti, setiap mata kuliah yang pernah diambilnya punya nilai lebih dari 0, dan biaya kuliahnya lunas',
  )
  for (const reader of ['staff', 'student'] as const) {
    expect(luluskanAsks(reader, 'd3')).toHaveLength(5)
    expect(luluskanAsks(reader, 'd1')).toEqual(luluskanAsks(reader, 'd3').filter((a) => !a.includes('tugas akhir')))
    expect(luluskanAsks(reader, 'd2')).toEqual(luluskanAsks(reader, 'd1'))
  }
})
