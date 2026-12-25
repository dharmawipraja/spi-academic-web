import { expect, test } from 'vitest'
import { CLOSED_CHIPS, luluskanFollowUp, type AttendanceRow, type Candidate, type MyGraduation, type Round, ceremonyLine, portalLines, roundFollowUps, actionFits, attendanceCounts, attendanceNote, closeSentence, closeBody, joiningWarning, withoutRefused, closedOutcomeText, fromWitaInput, isPastDeadline, laporanButton, laporanErrorField, laporanPreviewLine, phaseLine, toWitaInput, visibleCandidates, whatsappUrl, wisudaAsk, wisudaBody } from './graduation'

test('a wisuda action asks for a reason on Tidak ikut and Batal wisuda, with who it is for and who was left out', () => {
  expect(wisudaAsk('tidak_ikut', ['Kadek Sari'])).toEqual({
    step: 'reason',
    title: 'Tidak ikut',
    description: 'Kadek Sari tidak ikut gelombang ini dan menunggu gelombang wisuda berikutnya. Alasannya tersimpan di catatan.',
    confirmLabel: 'Tidak ikut',
  })
  expect(wisudaAsk('batal', ['A', 'B'], 1)).toEqual({
    step: 'reason',
    title: 'Batal wisuda',
    description: '2 mahasiswa (A, B) tidak akan ikut wisuda. Bila hanya salah dicatat Lulus, pakai Urungkan lulus di halaman mahasiswanya, lalu Urungkan unggah laporan bila laporannya juga salah. 1 tidak cocok untuk tindakan ini.',
    confirmLabel: 'Batal wisuda untuk 2 mahasiswa',
  })
})

test('the other wisuda actions confirm only for several students, or when some ticked were left out; one runs at once', () => {
  expect(wisudaAsk('tandai_bayar', ['Kadek Sari']).step).toBe('run')
  expect(wisudaAsk('tandai_bayar', ['A', 'B'])).toEqual({
    step: 'confirm',
    title: 'Tandai sudah bayar',
    description: '2 mahasiswa: A, B. Biaya wisuda ditandai sudah dibayar. Bila biaya kuliahnya belum lunas, statusnya menjadi Biaya kuliah belum lunas.',
    confirmLabel: 'Tandai sudah bayar untuk 2 mahasiswa',
  })
  expect(wisudaAsk('batal', ['A']).step).toBe('reason')
  expect(wisudaAsk('ikutkan_gelombang', ['A'], 2)).toMatchObject({ step: 'confirm', description: '1 mahasiswa: A. Mereka ikut gelombang ini lagi. 2 tidak cocok untuk tindakan ini.', confirmLabel: 'Ikutkan gelombang ini' })
})

test('a wisuda action sends its reason only where one is kept', () => {
  expect(wisudaBody('batal', ['r1'], 'pindah kota')).toEqual({ action: 'batal', ids: ['r1'], reason: 'pindah kota' })
  expect(wisudaBody('tandai_bayar', ['r1', 'r2'], 'ignored')).toEqual({ action: 'tandai_bayar', ids: ['r1', 'r2'] })
})

test('Pendaftaran tutup is a WITA date', () => {
  expect(isPastDeadline('2027-03-31', new Date('2027-03-31T15:59:00Z'))).toBe(false) // 23:59 WITA
  expect(isPastDeadline('2027-03-31', new Date('2027-03-31T16:00:00Z'))).toBe(true) // 00:00 WITA, the next day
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
  ).toEqual({ text: 'Ditutup 22 Apr: 148 diwisuda, 32 menunggu gelombang wisuda berikutnya.' })
})

test('phaseLine leaves out what is not known', () => {
  expect(phaseLine(round({ phase: 'pendaftaran_ditutup', ceremonyAt: null, location: null, counts: { ...round({}).counts, belum_bayar: 0 } })).text).toBe('Upacara diumumkan menyusul.')
  expect(phaseLine(round({ phase: 'pendaftaran_dibuka', counts: { ...round({}).counts, belum_bayar: 0 } })).text).toBe('Laporan yang masuk sampai 31 Mar ikut gelombang ini.')
})

// Which actions fit each wisuda word, written out. A tick is in the second list.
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

test('the laporan dialog reads what will happen from the preview, and names its button: the upload never makes Lulus', () => {
  expect(laporanPreviewLine('Fajar', { outcome: 'diterima' }, 'd1')).toBe('Laporan diterima. Fajar lulus lewat Luluskan, setelah nilai ujian laporan magangnya (rata-rata ketiga dosen) lebih dari 0, setiap semester kurikulumnya sudah diikuti, setiap mata kuliah yang pernah diambilnya punya nilai lebih dari 0, dan biaya kuliahnya lunas.')
  // D3 goes on to its tugas akhir first
  expect(laporanPreviewLine('Fajar', { outcome: 'diterima' }, 'd3')).toBe('Laporan diterima. Fajar lulus lewat Luluskan, setelah nilai ujian laporan magangnya (rata-rata ketiga dosen) lebih dari 0, tugas akhirnya diterima dengan nilai lebih dari 0, setiap semester kurikulumnya sudah diikuti, setiap mata kuliah yang pernah diambilnya punya nilai lebih dari 0, dan biaya kuliahnya lunas.')
  expect(laporanPreviewLine('Fajar', { outcome: 'ganti_file' }, 'd1')).toBe('Laporan diganti. Status Fajar dan nilainya tidak berubah.')
  expect(laporanButton('diterima')).toBe('Unggah laporan')
  expect(laporanButton('ganti_file')).toBe('Ganti laporan')
})

test('an upload error goes next to its field', () => {
  expect(laporanErrorField('BEFORE_MAGANG_START')).toBe('returnedOn')
  expect(laporanErrorField('TANGGAL_KEMBALI_BUKAN_TRAINING')).toBe('returnedOn')
  expect(laporanErrorField('FILE_TOO_LARGE')).toBe('file')
  expect(laporanErrorField('FILE_TYPE_NOT_ALLOWED')).toBe('file')
  expect(laporanErrorField('MAGANG_REQUIRED')).toBe('student')
  // The tugas akhir upload's refusals about the student
  expect(laporanErrorField('MAGANG_BELUM_LULUS')).toBe('student')
  expect(laporanErrorField('TUGAS_AKHIR_TIDAK_ADA')).toBe('student')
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
    '148 diwisuda. Tidak hadir: Eka Putri, Gede (2). 32 menunggu gelombang wisuda berikutnya. 182 menjadi Alumni: 180 yang lulus di gelombang ini, hadir atau tidak, dan 2 yang Batal wisuda.',
  )
  expect(closeSentence({ diwisuda: 10, tidakHadir: [], menunggu: 0, alumni: 10, alumniBatal: 0 })).toBe('10 diwisuda. 0 menunggu gelombang wisuda berikutnya. 10 menjadi Alumni: 10 yang lulus di gelombang ini, hadir atau tidak.')
})

test('withoutRefused takes the refused ids out of the ticks and keeps the rest', () => {
  const ticked = new Set(['1', '2', '3'])
  expect(withoutRefused(ticked, { ids: ['2', '9'] })).toEqual({ ticked: new Set(['1', '3']), refused: ['2', '9'] })
  for (const bad of [undefined, null, 'x', {}, { ids: 'a' }, { ids: [1, null] }]) expect(withoutRefused(ticked, bad)).toEqual({ ticked, refused: [] })
  expect(ticked.size).toBe(3)
})

const mine = (o: Partial<MyGraduation>): MyGraduation => ({
  status: 'lulus', level: 'd1', lulusOn: '2026-10-12', laporanReceivedOn: '2026-03-03', sisa: null, lunas: true, word: 'belum_bayar', reason: null, waitingBecause: null, lastRoundName: null, feePaidOn: null,
  round: { name: 'Gelombang 1 · 2027', ceremonyAt: '2027-04-24T01:00:00.000Z', location: 'Nusa Dua', registrationClosesOn: '2027-03-31', paymentInstructions: 'Rp 1.500.000 ke BCA 123' },
  ...o,
})
const HEAD = 'Selamat, Anda sudah Lulus (12 Okt 2026).'
const LAPORAN = { mark: 'done', text: 'Laporan akhir diterima · 3 Mar' }

test('portalLines: laporan in but not lunas says what Lulus waits for', () => {
  expect(portalLines(mine({ status: 'in_house', word: null as never, lulusOn: null, sisa: 2500000, round: null }))).toEqual({
    headline: null,
    steps: [],
    sentence: 'Laporan Anda sudah diterima. Anda Lulus setelah nilai ujian laporan magang Anda dari ketiga dosen lulus, kuliah di semua semester kurikulum Anda sudah diikuti, semua mata kuliah Anda lulus, biaya kuliah lunas (sisa Rp 2.500.000), dan Bagian Akademik meluluskan Anda.',
  })
  // SAK-87: Luluskan also needs every mata kuliah passed, and a D3's nilai tugas akhir
  expect(portalLines(mine({ status: 'in_house', level: 'd3', word: null as never, lulusOn: null, sisa: null, round: null })).sentence).toBe(
    'Laporan Anda sudah diterima. Anda Lulus setelah nilai ujian laporan magang Anda dari ketiga dosen lulus, tugas akhir Anda diterima dan nilainya lulus, kuliah di semua semester kurikulum Anda sudah diikuti, semua mata kuliah Anda lulus, biaya kuliah lunas, dan Bagian Akademik meluluskan Anda.',
  )
})

test('portalLines: a Cuti student is told to call Bagian Akademik, not to wait for lunas', () => {
  const l = portalLines(mine({ status: 'cuti', word: null as never, lulusOn: null, sisa: 0, round: null }))
  expect(l.sentence).toBe('Laporan Anda sudah diterima. Anda sedang Cuti; hubungi Bagian Akademik untuk melanjutkan.')
  expect(l.steps).toEqual([])
})

test('portalLines: belum_bayar gives the three steps with the payment instructions', () => {
  expect(portalLines(mine({}))).toEqual({
    headline: HEAD,
    steps: [
      LAPORAN,
      { mark: 'done', text: 'Biaya kuliah lunas' },
      { mark: 'todo', text: 'Bayar biaya wisuda sebelum 31 Mar', detail: 'Rp 1.500.000 ke BCA 123' },
      { mark: 'todo', text: 'Terdaftar setelah pembayaran Anda dicatat Bagian Akademik' },
    ],
    sentence: null,
  })
})

// SAK-42: the card matches the staff screens. Biaya kuliah is done only when lunas; sisa null alone can mean kasir has no
// Total bayar yet
test('portalLines: belum_bayar while biaya kuliah is not lunas keeps it a step to do', () => {
  expect(portalLines(mine({ lunas: false, sisa: 750000 })).steps.map((s) => [s.mark, s.text])).toEqual([
    ['done', LAPORAN.text],
    ['todo', 'Biaya kuliah belum lunas · sisa Rp 750.000'],
    ['todo', 'Bayar biaya wisuda sebelum 31 Mar'],
    ['todo', 'Terdaftar setelah pembayaran Anda dicatat Bagian Akademik dan biaya kuliah lunas'],
  ])
  expect(portalLines(mine({ lunas: false, sisa: null })).steps[1]).toEqual({ mark: 'todo', text: 'Biaya kuliah belum lunas' })
})

test('portalLines: belum_lunas asks for the kuliah fee, terdaftar is all done', () => {
  const bl = portalLines(mine({ word: 'belum_lunas', sisa: 500000, feePaidOn: '2027-03-10' }))
  expect(bl.steps.map((s) => [s.mark, s.text])).toEqual([
    ['done', LAPORAN.text],
    ['todo', 'Biaya kuliah belum lunas · sisa Rp 500.000'],
    ['done', 'Biaya wisuda dibayar · 10 Mar'],
    ['todo', 'Terdaftar setelah biaya kuliah lunas'],
  ])
  const t = portalLines(mine({ word: 'terdaftar', feePaidOn: '2027-03-10' }))
  expect(t.steps.every((s) => s.mark === 'done')).toBe(true)
  expect(t.steps.at(-1)?.text).toBe('Terdaftar')
})

test('portalLines: Tidak ikut names the reason and says the next gelombang follows', () => {
  expect(portalLines(mine({ word: 'tidak_ikut', reason: 'sakit' })).sentence).toBe('Anda tidak ikut Gelombang 1 · 2027 (sakit). Anda otomatis ikut gelombang wisuda berikutnya.')
  expect(portalLines(mine({ word: 'tidak_ikut', reason: null })).sentence).toBe('Anda tidak ikut Gelombang 1 · 2027. Anda otomatis ikut gelombang wisuda berikutnya.')
})

test('portalLines: Menunggu has one sentence per reason, and mentions a carried fee', () => {
  const w = (waitingBecause: MyGraduation['waitingBecause'], o: Partial<MyGraduation> = {}) => portalLines(mine({ word: 'menunggu', round: null, waitingBecause, lastRoundName: 'Gelombang 1 · 2027', ...o }))
  expect(w('lulus_setelah_tutup').sentence).toBe('Pendaftaran gelombang sebelumnya sudah tutup ketika Anda Lulus. Anda otomatis ikut gelombang wisuda berikutnya.')
  expect(w('tidak_ikut', { reason: 'sakit' }).sentence).toBe('Anda tidak ikut Gelombang 1 · 2027 (sakit). Anda otomatis ikut gelombang wisuda berikutnya.')
  expect(w('tidak_hadir').sentence).toBe('Anda tidak hadir di Gelombang 1 · 2027. Anda otomatis ikut gelombang wisuda berikutnya.')
  expect(w('belum_ada_gelombang').sentence).toBe('Belum ada gelombang wisuda. Anda otomatis ikut gelombang yang dibuka berikutnya.')
  expect(w('tidak_hadir', { feePaidOn: '2027-03-10' }).sentence).toBe('Anda tidak hadir di Gelombang 1 · 2027. Anda otomatis ikut gelombang wisuda berikutnya. Biaya wisuda sudah dibayar.')
  expect(w('belum_ada_gelombang').steps).toEqual([])
})

test('portalLines: Batal wisuda and Sudah diwisuda', () => {
  expect(portalLines(mine({ word: 'batal', round: null, reason: 'pindah' }))).toEqual({ headline: null, steps: [], sentence: 'Anda tidak terdaftar untuk wisuda. Hubungi Bagian Akademik bila ini keliru.' })
  expect(portalLines(mine({ word: 'sudah_diwisuda' })).sentence).toBe('Anda sudah diwisuda di Gelombang 1 · 2027.')
})

test('ceremonyLine: the day in WITA, or that it is still to be announced', () => {
  expect(ceremonyLine({ ceremonyAt: '2027-04-24T01:00:00.000Z', location: 'Nusa Dua' })).toBe('Sabtu, 24 Apr 2027 · 09.00 WITA · Nusa Dua')
  expect(ceremonyLine({ ceremonyAt: '2027-04-24T01:00:00.000Z', location: null })).toBe('Sabtu, 24 Apr 2027 · 09.00 WITA')
  expect(ceremonyLine({ ceremonyAt: null, location: 'Nusa Dua' })).toBe('Tanggal upacara diumumkan menyusul')
})

test('roundFollowUps: a passed ceremony to close, and a registration closing soon with students unpaid', () => {
  const lewat = round({ id: 'a', name: 'Gelombang 1', phase: 'upacara_lewat' })
  const soon = round({ id: 'b', name: 'Gelombang 2', phase: 'pendaftaran_dibuka', registrationClosesOn: '2027-03-31' })
  const later = round({ id: 'c', name: 'Gelombang 3', phase: 'pendaftaran_dibuka', registrationClosesOn: '2027-06-30' })
  expect(roundFollowUps([lewat, soon, later], '2027-03-20').map((f) => [f.kind, f.text])).toEqual([
    ['tutup', 'Upacara Gelombang 1 sudah lewat: catat kehadiran lalu tutup gelombang wisudanya.'],
    ['bayar', 'Pendaftaran Gelombang 2 tutup 31 Mar: 23 mahasiswa belum bayar biaya wisuda.'],
  ])
  // Nobody unpaid: nothing to chase
  expect(roundFollowUps([round({ phase: 'pendaftaran_dibuka', registrationClosesOn: '2027-03-31', counts: { ...soon.counts, belum_bayar: 0 } })], '2027-03-20')).toEqual([])
})

test('closeBody sends the ticked students who can be Hadir, and every student the page shows as Terdaftar (SAK-43)', () => {
  const row = (id: string, canAttend: boolean) => ({ id, canAttend })
  // c was refused as Hadir after it was ticked: the page no longer offers it, so it is neither Hadir nor shown as Terdaftar
  expect(closeBody([row('a', true), row('b', true), row('c', false), row('d', false)], new Set(['a', 'c']))).toEqual({ hadir: ['a'], terdaftar: ['a', 'b'] })
})

test('joiningWarning says who a later Pendaftaran tutup takes in before saving, also for a day that has passed (SAK-45)', () => {
  const now = new Date('2026-12-10T10:00:00+08:00')
  const round = { closedAt: null, registrationClosesOn: '2026-12-01' }
  // Moved later to a day already past: only those whose laporan came in by it join, so no count
  expect(joiningWarning(round, '2026-12-06', 3, now)).toBe('Mahasiswa yang menunggu gelombang wisuda berikutnya dan laporannya masuk sampai tanggal ini akan masuk gelombang ini saat disimpan.')
  // Moved to today or later: every waiting student's laporan is in by then
  expect(joiningWarning(round, '2026-12-10', 3, now)).toBe('3 mahasiswa yang menunggu gelombang wisuda berikutnya akan masuk gelombang ini saat disimpan.')
  // Nobody joins: moved earlier, unchanged, nobody waiting, no date, or a closed gelombang
  expect(joiningWarning(round, '2026-11-20', 3, now)).toBeNull()
  expect(joiningWarning(round, '2026-12-01', 3, now)).toBeNull()
  expect(joiningWarning(round, '2026-12-06', 0, now)).toBeNull()
  expect(joiningWarning(round, '', 3, now)).toBeNull()
  expect(joiningWarning({ ...round, closedAt: '2026-12-05T00:00:00Z' }, '2026-12-06', 3, now)).toBeNull()
})

// SAK-61: the dashboard's Luluskan line links to Laporan diterima with every nilai passed, which has no payment filter,
// so it counts what that list shows and says how many of them are lunas
test('luluskanFollowUp: the count the Magang list shows, and how many are lunas', () => {
  expect(luluskanFollowUp(0, 0)).toBeNull()
  expect(luluskanFollowUp(4, 0)).toBeNull()
  // The count without the payment filter failed or is behind: never "0 mahasiswa ...; 3 di antaranya"
  expect(luluskanFollowUp(0, 3)).toBe(luluskanFollowUp(3, 3))
  expect(luluskanFollowUp(3, 3)).toBe('3 mahasiswa siap diluluskan: semua syarat lulusnya sudah terpenuhi. Luluskan mereka.')
  expect(luluskanFollowUp(8, 3)).toBe('8 mahasiswa sudah memenuhi semua syarat lulus selain biaya kuliah; 3 di antaranya juga sudah lunas dan siap diluluskan. Luluskan melewati yang belum lunas.')
})
