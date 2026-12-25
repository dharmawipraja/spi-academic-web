import { expect, test } from 'vitest'
import type { components } from '@/lib/api/schema'
import { type Act, bulkMagangActions, canFixMagang, dialogStart, examBlocked, magangActions, recordActions, undoLulus, wisudaActions } from './entry-actions'

type Student = components['schemas']['StudentSummary']
// An In house D1 entry with no magang yet, nothing downstream; each test changes what it is about
const entry = (o: Record<string, unknown> = {}) =>
  ({
    status: 'in_house', level: 'd1', hasLaterProgram: false, origin: { kind: 'baru' }, ojtPartner: null, supervisor: null, cohort: null, graduation: null, alumni: null,
    ...o,
    magang: { state: 'belum', endedAs: null, placeSince: null, laporan: null, ujianLaporan: { average: null, done: 0 }, ...(o.magang as object) },
  }) as unknown as Student
const ids = (acts: Act[]) => acts.map((a) => a.action)
const labels = (acts: Act[]) => acts.map((a) => a.label)

test('each magang list offers its own actions, the same on its row menu and on the student card', () => {
  expect(ids(magangActions(entry()))).toEqual(['start'])
  expect(ids(magangActions(entry({ status: 'training', magang: { state: 'sedang' } })))).toEqual(['finish', 'move', 'supervisor', 'upload'])
  expect(ids(magangActions(entry({ magang: { state: 'menunggu_lunas', endedAs: 'kembali' } })))).toEqual(['nilai', 'luluskan'])
  expect(labels(magangActions(entry({ status: 'training', magang: { state: 'sedang' } })))).toEqual(['Kembali dari tempat magang', 'Pindah tempat', 'Ganti dosen pembimbing', 'Unggah laporan akhir'])
})

test('back from magang: Unggah laporan akhir and Isi nilai, and no Mulai magang (owner, 2026-11-19), also after a failed ujian laporan magang (SPI, 2026-12-05)', () => {
  const nilai = { action: 'nilai', label: 'Isi nilai' }
  expect(magangActions(entry({ magang: { state: 'menunggu_laporan', endedAs: 'kembali' } }))).toEqual([{ action: 'upload', label: 'Unggah laporan akhir' }, nilai])
  // An average of 0 is changed with Isi nilai; it never opens Mulai magang again
  expect(magangActions(entry({ magang: { state: 'menunggu_lunas', endedAs: 'kembali', ujianLaporan: { average: 0, done: 3 } } }))).toEqual([nilai, { action: 'luluskan', label: 'Luluskan' }])
  // Both are one student at a time
  expect(bulkMagangActions('menunggu_laporan')).toEqual([])
})

test('D3 tugas akhir: Unggah tugas akhir and Isi nilai on its list, Urungkan unggah tugas akhir once it is in; each one at a time', () => {
  // ta: the row's tugas akhir (magang.tugasAkhir), in by default in Laporan diterima
  const TA = { average: null, done: 0 }
  const d3 = (state: string, average: number | null = 80, ta: object | null = state === 'menunggu_lunas' ? TA : null) => entry({ level: 'd3', magang: { state, endedAs: 'kembali', laporan: { receivedOn: '2026-11-10' }, ujianLaporan: { average, done: average === null ? 2 : 3 }, tugasAkhir: ta } })
  expect(magangActions(d3('tugas_akhir'))).toEqual([{ action: 'upload_tugas_akhir', label: 'Unggah tugas akhir' }, { action: 'nilai', label: 'Isi nilai' }])
  expect(ids(magangActions(d3('menunggu_lunas')))).toEqual(['nilai', 'luluskan', 'upload_tugas_akhir', 'undo_tugas_akhir'])
  expect(labels(magangActions(d3('menunggu_lunas'))).at(-1)).toBe('Urungkan unggah tugas akhir')
  // The upload needs the ujian laporan magang average passed (the API's MAGANG_BELUM_LULUS): not while incomplete or 0; the Urungkan stays
  expect(magangActions(d3('tugas_akhir', null))).toEqual([{ action: 'nilai', label: 'Isi nilai' }])
  expect(ids(magangActions(d3('tugas_akhir', 0)))).toEqual(['nilai'])
  // A D3 waits in Laporan diterima until the ujian laporan magang passes (the API's magangStateSql), with no tugas akhir yet:
  // nothing to take back
  for (const average of [null, 0]) {
    expect(ids(magangActions(d3('menunggu_lunas', average, null))), String(average)).toEqual(['nilai', 'luluskan'])
    // Two or three dosen are done, and a 0 is a nilai too: the API takes the laporan back only once they are emptied (NILAI_ADA)
    expect(ids(recordActions(d3('menunggu_lunas', average, null)).perkuliahan.undo), String(average)).toEqual([])
  }
  // The row says whether the tugas akhir is in (SAK-37): one whose ujian laporan was later changed to 0, or had an aspect
  // emptied to re-grade it, keeps its Urungkan, and its laporan can't be taken back first
  for (const average of [0, null]) {
    expect(ids(magangActions(d3('menunggu_lunas', average))), String(average)).toEqual(['nilai', 'luluskan', 'undo_tugas_akhir'])
    expect(recordActions(d3('menunggu_lunas', average)).perkuliahan.undo, String(average)).toEqual([])
  }
  expect(ids(magangActions(d3('menunggu_lunas', 80, null)))).toEqual(['nilai', 'luluskan'])
  // D1 and D2 have no tugas akhir to replace or take back
  expect(ids(magangActions(entry({ level: 'd2', magang: { state: 'menunggu_lunas', endedAs: 'kembali' } })))).toEqual(['nilai', 'luluskan'])
  expect(bulkMagangActions('tugas_akhir')).toEqual([])
  // The Syarat lulus line of the tugas akhir links to its upload. That list comes after a passed ujian laporan, so its laporan
  // can't be taken back there: the nilai stands on it (NILAI_ADA), then the tugas akhir too (TUGAS_AKHIR_ADA)
  expect(recordActions(d3('tugas_akhir')).syarat).toEqual({ tugasAkhir: { action: 'upload_tugas_akhir', label: 'Unggah tugas akhir' }, nilai: { action: 'nilai', label: 'Isi nilai' } })
  expect(ids(recordActions(d3('tugas_akhir')).perkuliahan.undo)).toEqual([])
  expect(recordActions(d3('menunggu_lunas')).perkuliahan.undo).toEqual([])
})

test('an entry outside the four lists (Cuti, Keluar, Lulus, Naik program) has no magang action', () => {
  for (const status of ['cuti', 'keluar', 'lulus', 'naik_program']) expect(magangActions(entry({ status, magang: { state: null } })), status).toEqual([])
})

test('after a Berhenti, Mulai reads "Mulai magang lagi" and its dialog starts from that magang', () => {
  const partner = { id: 'p', name: 'Hotel A' }
  const dosen = { id: 'd', name: 'Ibu Made' }
  const stopped = entry({ ojtPartner: partner, supervisor: dosen, cohort: { id: 'k', name: 'D1 A' }, magang: { endedAs: 'berhenti', placeSince: '2026-08-01' } })
  expect(labels(magangActions(stopped))).toEqual(['Mulai magang lagi'])
  expect(dialogStart(stopped)).toEqual({ again: 'berhenti', current: { ojtPartner: partner, supervisor: dosen, placeSince: '2026-08-01', kelas: 'D1 A' } })
  expect(labels(magangActions(entry()))).toEqual(['Mulai magang'])
  expect(dialogStart(entry()).again).toBeNull()
  // Back with a failed ujian laporan magang: no Mulai magang lagi
  expect(dialogStart(entry({ magang: { endedAs: 'kembali', ujianLaporan: { average: 0, done: 3 } } })).again).toBeNull()
})

test('the bulk bar has every list action that works on several students; Unggah laporan akhir is one at a time', () => {
  expect(bulkMagangActions('belum')).toEqual([{ action: 'start', label: 'Mulai magang' }])
  expect(ids(bulkMagangActions('sedang'))).toEqual(['finish', 'move', 'supervisor'])
  expect(ids(bulkMagangActions('menunggu_lunas'))).toEqual(['luluskan'])
})

test('Perbaiki is offered on a magang until the entry is Lulus or Naik program', () => {
  for (const status of ['in_house', 'training', 'cuti', 'keluar']) expect(canFixMagang(status as Student['status']), status).toBe(true)
  expect(canFixMagang('lulus')).toBe(false)
  expect(canFixMagang('naik_program')).toBe(false)
})

test('the Syarat lulus links: Mulai magang while Belum magang, Unggah laporan akhir while Training or back without it', () => {
  expect(recordActions(entry()).syarat).toEqual({ magang: { action: 'start', label: 'Mulai magang' } })
  expect(recordActions(entry({ magang: { endedAs: 'berhenti' } })).syarat.magang?.label).toBe('Mulai magang lagi')
  const upload = { laporan: { action: 'upload', label: 'Unggah laporan akhir' } }
  expect(recordActions(entry({ status: 'training', magang: { state: 'sedang' } })).syarat).toEqual(upload)
  const nilai = { nilai: { action: 'nilai', label: 'Isi nilai' } }
  expect(recordActions(entry({ magang: { state: 'menunggu_laporan', endedAs: 'kembali' } })).syarat).toEqual({ ...upload, ...nilai })
  expect(recordActions(entry({ magang: { state: 'menunggu_lunas', endedAs: 'kembali' } })).syarat).toEqual(nilai)
})

test('Perkuliahan: Ubah status until Lulus or Naik program, Lanjut program toward a higher program, Ganti laporan once a laporan is in', () => {
  expect(recordActions(entry()).perkuliahan.main).toEqual([
    { action: 'status', label: 'Ubah status perkuliahan' },
    { action: 'continue', label: 'Lanjut program' },
  ])
  // Training can't continue; D3 has nowhere to go; a later entry already exists
  expect(ids(recordActions(entry({ status: 'training', magang: { state: 'sedang' } })).perkuliahan.main)).toEqual(['status'])
  expect(ids(recordActions(entry({ level: 'd3' })).perkuliahan.main)).toEqual(['status'])
  expect(ids(recordActions(entry({ hasLaterProgram: true })).perkuliahan.main)).toEqual(['status'])
  const lulus = (word: string) => entry({ status: 'lulus', magang: { state: null }, graduation: { word, feePaid: false, lulusVia: 'luluskan' } })
  expect(recordActions(lulus('menunggu')).perkuliahan.main).toEqual([
    { action: 'upload', label: 'Ganti laporan' },
    { action: 'continue', label: 'Lanjut program' },
  ])
  // Batal wisuda brings the student back with Ikutkan wisuda lagi, not a new laporan
  expect(ids(recordActions(lulus('batal')).perkuliahan.main)).toEqual(['continue'])
  expect(recordActions(entry({ status: 'naik_program', hasLaterProgram: true, magang: { state: null } })).perkuliahan.main).toEqual([])
  // Before Lulus, a laporan already in is replaced here too (a revised one after its ujian laporan failed); not one still to come
  expect(ids(recordActions(entry({ magang: { state: 'menunggu_lunas', endedAs: 'kembali' } })).perkuliahan.main)).toEqual(['upload', 'status', 'continue'])
  expect(ids(recordActions(entry({ level: 'd3', magang: { state: 'tugas_akhir', endedAs: 'kembali' } })).perkuliahan.main)).toEqual(['upload', 'status'])
  expect(ids(recordActions(entry({ magang: { state: 'menunggu_laporan', endedAs: 'kembali' } })).perkuliahan.main)).toEqual(['status', 'continue'])
})

test('a Lulus D3 with its tugas akhir in gets Ganti tugas akhir next to Ganti laporan, not with a Batal wisuda (SAK-76)', () => {
  const d3 = (word: string, ta = true) => entry({ level: 'd3', status: 'lulus', magang: { state: null, ...(ta && { tugasAkhir: { receivedOn: '2027-01-10' } }) }, graduation: { word, feePaid: false, lulusVia: 'luluskan' } })
  expect(recordActions(d3('menunggu')).perkuliahan.main).toEqual([
    { action: 'upload', label: 'Ganti laporan' },
    { action: 'upload_tugas_akhir', label: 'Ganti tugas akhir' },
  ])
  expect(ids(recordActions(d3('batal')).perkuliahan.main)).toEqual([])
  expect(ids(recordActions(d3('menunggu', false)).perkuliahan.main)).toEqual(['upload'])
})

test('Urungkan lulus only while nothing downstream has happened; its words follow how the student became Lulus', () => {
  const lulus = (g: object = {}, o: object = {}) => entry({ status: 'lulus', magang: { state: null }, graduation: { word: 'menunggu', feePaid: false, lulusVia: 'luluskan', ...g }, ...o })
  expect(recordActions(lulus()).perkuliahan.undo).toEqual([{ action: 'undo_lulus', label: 'Urungkan lulus…' }])
  expect(recordActions(lulus({ lulusVia: 'unggah' })).perkuliahan.undo).toEqual([{ action: 'undo_lulus', label: 'Urungkan unggah laporan…' }])
  // Before Lulus, a laporan in is undone by itself: every upload lands there since 2026-11-28
  expect(recordActions(entry({ magang: { state: 'menunggu_lunas', endedAs: 'kembali', laporan: { receivedOn: '2026-11-10' } } })).perkuliahan.undo).toEqual([{ action: 'undo_lulus', label: 'Urungkan unggah laporan…' }])
  expect(recordActions(entry({ magang: { state: 'menunggu_laporan', endedAs: 'kembali' } })).perkuliahan.undo).toEqual([])
  for (const word of ['belum_bayar', 'belum_lunas']) expect(ids(recordActions(lulus({ word })).perkuliahan.undo), word).toEqual(['undo_lulus'])
  // In a gelombang's result, fee paid, a Status alumni, or a later program: too late
  for (const word of ['terdaftar', 'tidak_ikut', 'sudah_diwisuda', 'batal']) expect(recordActions(lulus({ word })).perkuliahan.undo, word).toEqual([])
  expect(recordActions(lulus({ feePaid: true })).perkuliahan.undo).toEqual([])
  expect(recordActions(lulus({}, { alumni: { status: 'landbase' } })).perkuliahan.undo).toEqual([])
  expect(recordActions(lulus({}, { hasLaterProgram: true })).perkuliahan.undo).toEqual([])
  // SAK-54: a transkrip download gave the No Sertifikat, which the API refuses to undo until Admin Sistem takes it back
  expect(recordActions(lulus({}, { certificateGiven: true })).perkuliahan.undo).toEqual([])
})

// The page's link and Perbaiki kesalahan both ask undoLulus, so they can't disagree
test('undoLulus: what is in the way of Urungkan lulus, in the order the API refuses (lulusUndoRefusal)', () => {
  const lulus = (g: object = {}, o: object = {}) => entry({ status: 'lulus', magang: { state: null }, graduation: { word: 'menunggu', feePaid: false, lulusVia: 'luluskan', roundName: null, lastRoundName: null, ...g }, ...o })
  expect(undoLulus(lulus())).toEqual({ label: 'Urungkan lulus', blocked: null })
  // Tidak hadir or Tidak ikut in a gelombang since closed, and waiting again: too late, whatever else stands
  const attended = lulus({ lastRoundName: 'Gelombang 1 · 2026', feePaid: true }, { hasLaterProgram: true })
  expect(undoLulus(attended)?.blocked).toBe('ia sudah tercatat di Gelombang 1 · 2026, yang sudah ditutup')
  expect(recordActions(lulus({ lastRoundName: 'Gelombang 1 · 2026' })).perkuliahan.undo).toEqual([])
  const all = { alumni: { status: 'landbase' }, hasLaterProgram: true, certificateGiven: true }
  expect(undoLulus(lulus({ feePaid: true }, all))?.blocked).toContain('Lanjut program')
  expect(undoLulus(lulus({ feePaid: true }, { ...all, hasLaterProgram: false }))?.blocked).toContain('status alumninya')
  expect(undoLulus(lulus({ feePaid: true }, { certificateGiven: true }))?.blocked).toContain('biaya wisudanya')
  expect(undoLulus(lulus({ word: 'tidak_ikut', roundName: 'Gelombang 2 · 2027' }, { certificateGiven: true }))?.blocked).toBe('ia sedang Tidak ikut di Gelombang 2 · 2027: pilih Ikutkan gelombang ini dulu di halaman Wisuda')
  expect(undoLulus(lulus({ word: 'batal' }))?.blocked).toBe('wisudanya Batal: pilih Ikutkan wisuda lagi dulu di halaman Wisuda')
  expect(undoLulus(lulus({}, { certificateGiven: true }))?.blocked).toContain('No Sertifikatnya')
})

test('undoLulus before Lulus: Urungkan unggah laporan once the laporan is in, and what is in its way', () => {
  const label = 'Urungkan unggah laporan'
  const back = (magang: object = {}, o: object = {}) => entry({ magang: { state: 'menunggu_lunas', endedAs: 'kembali', laporan: { receivedOn: '2026-11-10' }, laporanLock: null, ...magang }, ...o })
  expect(undoLulus(entry())).toBeNull()
  expect(undoLulus(entry({ magang: { state: 'menunggu_laporan', endedAs: 'kembali' } }))).toBeNull()
  expect(undoLulus(entry({ status: 'naik_program', magang: { state: null, laporan: { receivedOn: '2026-11-10' } } }))).toBeNull()
  expect(undoLulus(back())).toEqual({ label, blocked: null })
  expect(undoLulus(back({ ujianLaporan: { average: null, done: 1 } }))?.blocked).toBe('nilai ujian laporan magangnya sudah diisi. Kosongkan dulu nilainya lewat Isi nilai')
  expect(undoLulus(back({ tugasAkhir: { average: null, done: 0 } }, { level: 'd3' }))?.blocked).toBe('tugas akhirnya sudah diunggah: urungkan dulu unggah tugas akhirnya')
  expect(undoLulus(back({ laporanLock: 'lulus' }))?.blocked).toBe('laporan ini milik program sebelumnya yang sudah Lulus')
  expect(undoLulus(back({ laporanLock: 'lanjut' }))?.blocked).toBe('laporan ini masuk sebelum Lanjut program: urungkan dulu lanjut programnya')
  expect(undoLulus(back({ state: null }, { status: 'cuti' }))?.blocked).toBe('statusnya Cuti')
})

test('Urungkan lanjut program on a continued entry nobody has worked on yet', () => {
  expect(recordActions(entry({ origin: { kind: 'lanjut' } })).perkuliahan.undo).toEqual([{ action: 'cancel_continue', label: 'Urungkan lanjut program…' }])
  expect(recordActions(entry()).perkuliahan.undo).toEqual([])
  // The API's CONTINUE_IN_USE (nilai, absensi, a hand-added class or magang): not offered; Perbaiki kesalahan says why
  expect(recordActions(entry({ origin: { kind: 'lanjut' }, cancelContinueBlocked: true })).perkuliahan.undo).toEqual([])
})

test('the Wisuda step offers the actions its word fits; the Alumni step opens once Lulus', () => {
  expect(recordActions(entry()).wisuda.main).toEqual([])
  expect(recordActions(entry({ status: 'lulus', magang: { state: null }, graduation: { word: 'belum_bayar', feePaid: false, lulusVia: 'luluskan' } })).wisuda.main).toEqual([
    { action: 'tandai_bayar', label: 'Tandai sudah bayar' },
    { action: 'tidak_ikut', label: 'Tidak ikut' },
    { action: 'batal', label: 'Batal wisuda' },
  ])
  expect(recordActions(entry({ status: 'lulus', magang: { state: null } })).alumni.main).toEqual([{ action: 'alumni', label: 'Ubah status alumni' }])
  expect(recordActions(entry()).alumni.main).toEqual([])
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

// SAK-84: a D3 carrying its D2's laporan is offered only what the API takes through the D3 (laporanLock)
test('a carried laporan locked to the earlier entry offers no Ganti laporan or Urungkan unggah laporan the API refuses', () => {
  const d3 = (laporanLock: string | null, o: object = {}) =>
    entry({ level: 'd3', magang: { state: 'tugas_akhir', endedAs: 'kembali', laporan: { receivedOn: '2026-11-10' }, laporanLock }, ...o })
  expect(ids(recordActions(d3(null)).perkuliahan.main)).toContain('upload')
  expect(ids(recordActions(d3(null)).perkuliahan.undo)).toEqual(['undo_lulus'])
  // In on the D2 before Lanjut program: Urungkan lanjut program comes first, the file can still be replaced
  expect(ids(recordActions(d3('lanjut')).perkuliahan.main)).toContain('upload')
  expect(ids(recordActions(d3('lanjut')).perkuliahan.undo)).toEqual([])
  // The D2 is Lulus on it: changed only on the D2's page
  expect(ids(recordActions(d3('lulus')).perkuliahan.main)).not.toContain('upload')
  expect(ids(recordActions(d3('lulus')).perkuliahan.undo)).toEqual([])
  const lulus = d3('lulus', { status: 'lulus', graduation: { word: 'menunggu', feePaid: false, lulusVia: 'unggah' } })
  expect(ids(recordActions(lulus).perkuliahan.main)).not.toContain('upload')
  expect(ids(recordActions(lulus).perkuliahan.undo)).toEqual([])
})

// SAK-84: Isi nilai blocks an exam's parts until its document is in, with why, as the API refuses them (dosen still pickable)
test('examBlocked: the parts wait for the laporan, and a D3 tugas akhir for its document', () => {
  const s = (magang: object, level = 'd3') => entry({ level, magang })
  expect(examBlocked(s({ laporan: null }), 'ujian_laporan')).toBe('Bagian nilainya diisi setelah laporan akhirnya diterima.')
  expect(examBlocked(s({ laporan: { receivedOn: '2026-11-10' } }), 'ujian_laporan')).toBeNull()
  expect(examBlocked(s({ laporan: { receivedOn: '2026-11-10' }, tugasAkhir: null }), 'tugas_akhir')).toBe('Bagian nilainya diisi setelah tugas akhirnya diunggah.')
  expect(examBlocked(s({ laporan: { receivedOn: '2026-11-10' }, tugasAkhir: { average: null, done: 0 } }), 'tugas_akhir')).toBeNull()
})
