import { expect, test } from 'vitest'
import { CLOSED_CHIPS, type AttendanceRow, type Candidate, type Round, actionFits, attendanceCounts, attendanceNote, canFixAttendance, ceremonyPassed, closeSentence, withoutRefused, closedOutcomeText, fromWitaInput, isPastDeadline, laporanButton, laporanErrorField, laporanPreviewLine, phaseLine, toWitaInput, visibleCandidates, whatsappUrl } from './graduation'

test('Pendaftaran tutup is a WITA date', () => {
  expect(isPastDeadline('2027-03-31', new Date('2027-03-31T15:59:00Z'))).toBe(false) // 23:59 WITA
  expect(isPastDeadline('2027-03-31', new Date('2027-03-31T16:00:00Z'))).toBe(true) // 00:00 WITA, the next day
  // A round can be closed from the moment its ceremony starts; with no date, never
  expect([ceremonyPassed(null), ceremonyPassed('2027-06-12T01:00:00.000Z', new Date('2027-06-12T00:59:00Z')), ceremonyPassed('2027-06-12T01:00:00.000Z', new Date('2027-06-12T01:00:00Z'))]).toEqual([false, false, true])
})

test('the ceremony time is typed and shown in WITA', () => {
  expect(toWitaInput('2027-06-12T01:00:00.000Z')).toBe('2027-06-12T09:00')
  expect(fromWitaInput('2027-06-12T09:00')).toBe('2027-06-12T09:00:00+08:00')
  expect(toWitaInput(null)).toBe('')
  expect(fromWitaInput('')).toBeNull()
})

const round = (o: Partial<Round>): Round =>
  ({ id: 'r1', name: 'Gelombang 1 · 2027', registrationClosesOn: '2027-03-31', ceremonyAt: '2027-04-24T01:00:00.000Z', location: 'Nusa Dua', closedAt: null, phase: 'pendaftaran_dibuka', counts: { belum_bayar: 23, belum_lunas: 2, terdaftar: 150, tidak_ikut: 5, menunggu: 0, sudah_diwisuda: 0, batal: 0, tidak_hadir: 0 }, ...o }) as Round

test('phaseLine gives each phase its sentence and, once the ceremony has passed, the main button', () => {
  expect(phaseLine(round({ phase: 'pendaftaran_dibuka' }))).toEqual({ text: 'Laporan yang masuk sampai 31 Mar ikut gelombang ini. 23 belum bayar.' })
  expect(phaseLine(round({ phase: 'pendaftaran_ditutup' }))).toEqual({ text: 'Upacara Sab 24 Apr, 09.00 WITA · Nusa Dua. 23 belum bayar.' })
  expect(phaseLine(round({ phase: 'upacara_lewat' }))).toEqual({ text: 'Upacara sudah lewat. Catat kehadiran untuk menutup gelombang.', action: 'tutup' })
  expect(
    phaseLine(round({ phase: 'selesai', closedAt: '2027-04-22T05:00:00.000Z', counts: { ...round({}).counts, sudah_diwisuda: 148, tidak_hadir: 2, tidak_ikut: 30 } })),
  ).toEqual({ text: 'Ditutup 22 Apr: 148 diwisuda, 32 menunggu gelombang berikutnya.' })
})

test('phaseLine leaves out what is not known', () => {
  expect(phaseLine(round({ phase: 'pendaftaran_ditutup', ceremonyAt: null, location: null, counts: { ...round({}).counts, belum_bayar: 0 } })).text).toBe('Upacara diumumkan menyusul.')
  expect(phaseLine(round({ phase: 'pendaftaran_dibuka', counts: { ...round({}).counts, belum_bayar: 0 } })).text).toBe('Laporan yang masuk sampai 31 Mar ikut gelombang ini.')
})

// Spec §6.3's "Fits" column, written out per word. A tick is in the second list.
const FITS: Record<string, { fee: string[]; noFee: string[] }> = {
  belum_bayar: { fee: ['hapus_tanda_bayar', 'tidak_ikut', 'batal'], noFee: ['tandai_bayar', 'tidak_ikut', 'batal'] },
  belum_lunas: { fee: ['hapus_tanda_bayar', 'tidak_ikut', 'batal'], noFee: ['tandai_bayar', 'tidak_ikut', 'batal'] },
  terdaftar: { fee: ['hapus_tanda_bayar', 'tidak_ikut', 'batal'], noFee: ['tandai_bayar', 'tidak_ikut', 'batal'] },
  tidak_ikut: { fee: ['hapus_tanda_bayar', 'ikutkan_gelombang', 'batal'], noFee: ['tandai_bayar', 'ikutkan_gelombang', 'batal'] },
  menunggu: { fee: ['hapus_tanda_bayar', 'batal'], noFee: ['batal'] },
  sudah_diwisuda: { fee: [], noFee: [] },
  batal: { fee: ['hapus_tanda_bayar', 'ikutkan_wisuda'], noFee: ['ikutkan_wisuda'] },
}
const ACTIONS = ['tandai_bayar', 'hapus_tanda_bayar', 'tidak_ikut', 'ikutkan_gelombang', 'batal', 'ikutkan_wisuda'] as const

test.each(Object.entries(FITS).flatMap(([word, f]) => [[word, true, f.fee], [word, false, f.noFee]] as const))('actionFits for %s with fee ticked %s', (word, ticked, fits) => {
  const c = { word, feePaidAt: ticked ? '2027-03-01' : null } as Candidate
  for (const a of ACTIONS) expect(actionFits(a, c), a).toBe(fits.includes(a))
})

test('the WhatsApp link turns a stored No HP starting 0 or 62 into wa.me/62…', () => {
  expect(whatsappUrl('0812-3456 789')).toBe('https://wa.me/628123456789')
  expect(whatsappUrl('+62 813 111')).toBe('https://wa.me/62813111')
  expect(whatsappUrl('62813111')).toBe('https://wa.me/62813111')
  expect(whatsappUrl(null)).toBeUndefined()
})

test('the laporan dialog reads what will happen from the preview, and names its button', () => {
  const p = (o: object) => ({ outcome: 'lulus_gelombang', roundName: 'Gelombang 1 · 2027', sisa: null, ...o }) as Parameters<typeof laporanPreviewLine>[1]
  expect(laporanPreviewLine('Fajar', p({}))).toBe('Fajar Lulus dan masuk Gelombang 1 · 2027')
  expect(laporanPreviewLine('Fajar', p({ outcome: 'lulus_menunggu', roundName: null }))).toBe('Fajar Lulus dan menunggu gelombang berikutnya')
  expect(laporanPreviewLine('Fajar', p({ outcome: 'belum_lunas', sisa: 500000 }))).toBe('Laporan disimpan. Fajar Lulus setelah biaya kuliah lunas (sisa Rp 500.000).')
  expect(laporanPreviewLine('Fajar', p({ outcome: 'ganti_file' }))).toBe('Laporan diganti. Status Fajar tidak berubah.')
  expect(laporanButton('Fajar', 'lulus_gelombang')).toBe('Unggah dan luluskan Fajar')
  expect(laporanButton('Fajar', 'lulus_menunggu')).toBe('Unggah dan luluskan Fajar')
  expect(laporanButton('Fajar', 'belum_lunas')).toBe('Unggah laporan')
  expect(laporanButton('Fajar', 'ganti_file')).toBe('Ganti laporan')
})

test('an upload error goes next to its field', () => {
  expect(laporanErrorField('BEFORE_MAGANG_START')).toBe('returnedOn')
  expect(laporanErrorField('TANGGAL_KEMBALI_BUKAN_TRAINING')).toBe('returnedOn')
  expect(laporanErrorField('FILE_TOO_LARGE')).toBe('file')
  expect(laporanErrorField('FILE_TYPE_NOT_ALLOWED')).toBe('file')
  expect(laporanErrorField('MAGANG_REQUIRED')).toBe('student')
  expect(laporanErrorField('NETWORK_ERROR')).toBe('general')
  expect(laporanErrorField('')).toBe('general')
})

test('a closed gelombang filters and exports by the API words: Hadir is sudah_diwisuda', () => {
  expect(CLOSED_CHIPS.map((c) => c.word)).toEqual(['sudah_diwisuda', 'tidak_hadir', 'tidak_ikut'])
  expect(closedOutcomeText({ outcome: 'hadir', tidakIkutReason: null })).toBe('Diwisuda')
  expect(closedOutcomeText({ outcome: 'tidak_hadir', tidakIkutReason: null })).toBe('Tidak hadir')
  expect(closedOutcomeText({ outcome: 'tidak_ikut', tidakIkutReason: 'sudah bekerja' })).toBe('Tidak ikut: sudah bekerja')
})

test('the list is searched by name or NIM, narrowed by the chip and sorted', () => {
  const c = (nim: string, name: string, word: string, outcome: string | null = null) => ({ nim, name, word, outcome }) as Candidate
  const rows = [c('2', 'Budi', 'terdaftar'), c('1', 'Citra', 'belum_bayar'), c('3', 'Ayu', 'belum_bayar')]
  expect(visibleCandidates(rows, {}).map((r) => r.nim)).toEqual(['1', '2', '3'])
  expect(visibleCandidates(rows, { sort: 'name', dir: 'desc' }).map((r) => r.name)).toEqual(['Citra', 'Budi', 'Ayu'])
  expect(visibleCandidates(rows, { word: 'belum_bayar' }).map((r) => r.nim)).toEqual(['1', '3'])
  expect(visibleCandidates(rows, { q: ' ayu ' }).map((r) => r.nim)).toEqual(['3'])
  expect(visibleCandidates(rows, { q: '2' }).map((r) => r.name)).toEqual(['Budi'])
  const closed = [c('1', 'A', 'sudah_diwisuda', 'hadir'), c('2', 'B', 'menunggu', 'tidak_hadir')]
  expect(visibleCandidates(closed, { closed: true, word: 'sudah_diwisuda' }).map((r) => r.nim)).toEqual(['1'])
})

const att = (o: Partial<AttendanceRow>): AttendanceRow => ({ id: 'a', nim: '24FBS1', name: 'A', word: 'terdaftar', preTicked: true, canAttend: true, note: null, reason: null, sisa: null, ...o })

test('attendanceCounts counts unticked Terdaftar as tidak hadir and every non-attending row as tidak ikut', () => {
  const rows = [att({ id: '1' }), att({ id: '2' }), att({ id: '3', preTicked: false, note: 'gabung_setelah_upacara' }), att({ id: '4', word: 'belum_bayar', canAttend: false, note: 'belum_bayar' }), att({ id: '5', word: 'tidak_ikut', canAttend: false, note: 'tidak_ikut' })]
  expect(attendanceCounts(rows, new Set(['1', '2']))).toEqual({ hadir: 2, tidakHadir: 1, tidakIkut: 2 })
  expect(attendanceCounts(rows, new Set(['1']))).toEqual({ hadir: 1, tidakHadir: 2, tidakIkut: 2 })
  // A tick on a row that cannot attend is not counted
  expect(attendanceCounts(rows, new Set(['4']))).toEqual({ hadir: 0, tidakHadir: 3, tidakIkut: 2 })
})

test('attendanceNote says why a row is unticked or cannot be ticked', () => {
  expect(attendanceNote(att({}))).toBe('Terdaftar')
  expect(attendanceNote(att({ note: 'bayar_setelah_upacara', preTicked: false }))).toBe('Terdaftar · dicatat bayar setelah upacara')
  expect(attendanceNote(att({ note: 'gabung_setelah_upacara', preTicked: false }))).toBe('Terdaftar · masuk gelombang setelah upacara')
  expect(attendanceNote(att({ note: 'belum_lunas', canAttend: false, sisa: 500000 }))).toBe('Biaya kuliah belum lunas (sisa Rp 500.000) · tidak bisa ditandai hadir. Menjadi Tidak ikut.')
  expect(attendanceNote(att({ note: 'belum_bayar', canAttend: false }))).toBe('Belum bayar · menjadi Tidak ikut (belum bayar biaya wisuda)')
  expect(attendanceNote(att({ note: 'tidak_ikut', canAttend: false, reason: 'sudah bekerja' }))).toBe('Tidak ikut: sudah bekerja')
})

test('closeSentence names the no-shows and counts the two Alumni groups apart', () => {
  expect(closeSentence({ diwisuda: 148, tidakHadir: ['Eka Putri', 'Gede'], menunggu: 32, alumni: 180, alumniBatal: 2 })).toBe(
    '148 diwisuda. Tidak hadir: Eka Putri, Gede (2). 32 menunggu gelombang berikutnya. 182 menjadi Alumni: 180 yang lulus di gelombang ini, hadir atau tidak, dan 2 yang Batal wisuda.',
  )
  expect(closeSentence({ diwisuda: 10, tidakHadir: [], menunggu: 0, alumni: 10, alumniBatal: 0 })).toBe('10 diwisuda. 0 menunggu gelombang berikutnya. 10 menjadi Alumni: 10 yang lulus di gelombang ini, hadir atau tidak.')
})

test('Koreksi kehadiran is offered to Hadir, Tidak hadir and the automatic belum lunas Tidak ikut', () => {
  expect([{ outcome: 'hadir' }, { outcome: 'tidak_hadir' }, { outcome: 'tidak_ikut', tidakIkutReason: 'biaya kuliah belum lunas' }, { outcome: 'tidak_ikut', tidakIkutReason: 'sudah bekerja' }, { outcome: 'tidak_ikut', tidakIkutReason: 'belum bayar biaya wisuda' }, { outcome: null }].map((c) => canFixAttendance(c as Candidate))).toEqual([true, true, true, false, false, false])
})

test('withoutRefused takes the refused ids out of the ticks and keeps the rest', () => {
  const ticked = new Set(['1', '2', '3'])
  expect(withoutRefused(ticked, { ids: ['2', '9'] })).toEqual({ ticked: new Set(['1', '3']), refused: ['2', '9'] })
  for (const bad of [undefined, null, 'x', {}, { ids: 'a' }, { ids: [1, null] }]) expect(withoutRefused(ticked, bad)).toEqual({ ticked, refused: [] })
  expect(ticked.size).toBe(3)
})
