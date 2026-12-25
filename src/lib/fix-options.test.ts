import { expect, test } from 'vitest'
import type { components } from '@/lib/api/schema'
import { fixOptions } from './fix-options'
import { EXAM_WEIGHTS } from './nilai'

type Student = components['schemas']['StudentSummary']
type History = Parameters<typeof fixOptions>[1]

const student = (o: Partial<Student> = {}) =>
  ({ id: 'p1', status: 'in_house', origin: { kind: 'baru' }, graduation: null, alumni: null, hasLaterProgram: false, ojtPartner: null, supervisor: null, level: 'd1', ...o,
    magang: { state: null, laporan: null, laporanLock: null, ujianLaporan: { average: null, done: 0 }, tugasAkhir: null, ...o.magang } }) as unknown as Student
const history = (o: Partial<History> = {}): History => ({ magang: [], magangUndo: null, periods: [], classes: [], ...o }) as History
const by = (s: Student, h = history()) => Object.fromEntries(fixOptions(s, h).map((f) => [f.key, f]))

test('an In house student: status, program and data can be fixed; nothing about magang or lulus is offered', () => {
  const f = by(student(), history({ periods: [{ editable: true }] as History['periods'] }))
  expect(Object.keys(f)).toEqual(['status', 'tanggal', 'program', 'data'])
  expect([f.status?.ok, f.status?.target, f.tanggal?.target, f.program?.ok]).toEqual([true, 'status', 'riwayat_status', true])
})

test('magang: the latest step names its Urungkan; without one, says why', () => {
  const magang = [{}] as History['magang']
  expect(by(student({ status: 'training' }), history({ magang, magangUndo: 'pindah' })).magang_step).toMatchObject({ ok: true, how: 'Pakai Urungkan pindah di kotak Magang.', target: 'magang' })
  expect(by(student({ status: 'training' }), history({ magang })).magang_step).toMatchObject({ ok: false, how: 'Langkah terakhirnya sudah tidak bisa diurungkan (sudah ada langkah sesudahnya).' })
})

test('Lulus keliru: offered while nothing came after; otherwise names what is in the way, first things first', () => {
  const lulus = (g: object, o: Partial<Student> = {}) => by(student({ status: 'lulus', graduation: { word: 'belum_bayar', feePaid: false, lulusVia: 'unggah', ...g } as unknown as Student['graduation'], ...o }), history({ magang: [{}] as History['magang'] })).lulus
  expect(lulus({})).toMatchObject({ ok: true, target: 'undo_lulus', button: 'Urungkan unggah laporan…', how: 'Urungkan unggah laporan: laporan, Lulus dan data wisudanya dibatalkan.' })
  expect(lulus({ lulusVia: 'luluskan' })).toMatchObject({ ok: true, target: 'undo_lulus', button: 'Urungkan lulus…', how: 'Urungkan lulus: Lulus dan data wisudanya dihapus; laporan akhirnya tetap ada.' })
  expect(lulus({ feePaid: true })).toMatchObject({ ok: false, how: 'Urungkan unggah laporan tidak bisa: biaya wisudanya sudah ditandai bayar: hapus tanda bayarnya dulu di halaman Wisuda.' })
  expect(lulus({ word: 'sudah_diwisuda', lulusVia: 'luluskan' })).toMatchObject({ ok: false, how: 'Urungkan lulus tidak bisa: ia sudah tercatat Sudah diwisuda di gelombang wisuda.' })
  // SAK-54: the API's UNDO_NOMOR_SERTIFIKAT, said before the button is pressed
  expect(lulus({ lulusVia: 'luluskan' }, { certificateGiven: true })).toMatchObject({ ok: false, how: 'Urungkan lulus tidak bisa: No Sertifikatnya sudah diberikan saat transkripnya diunduh. Minta Admin Sistem menarik nomor itu lewat Tarik kembali nomor di Pengaturan dokumen dulu.' })
  expect(by(student({ status: 'lulus' })).status).toMatchObject({ ok: false })
})

test('Laporan salah diunggah: offered once the laporan is in, and named as the last magang step', () => {
  const magang = [{}] as History['magang']
  const back = (m: object = {}) => by(student({ magang: { state: 'menunggu_lunas', laporan: { name: 'l.pdf', url: 'u', receivedOn: '2026-11-10' }, ...m } as unknown as Student['magang'] }), history({ magang }))
  expect(back().laporan).toMatchObject({ ok: true, target: 'undo_lulus', button: 'Urungkan unggah laporan…', how: 'Urungkan unggah laporan: laporannya dibuang, lalu bisa diunggah lagi.' })
  expect(back().magang_step).toMatchObject({ ok: false, how: 'Langkah terakhirnya unggah laporan akhir: lihat "Laporan salah diunggah" di bawah.' })
  expect(back({ ujianLaporan: { average: 80, done: 3 } }).laporan).toMatchObject({ ok: false, how: 'Urungkan unggah laporan tidak bisa: nilai ujian laporan magangnya sudah diisi. Kosongkan dulu nilainya lewat Isi nilai.' })
  expect(by(student(), history({ magang })).laporan).toBeUndefined()
})

test('Lanjut program keliru: only on a continued entry; its classes alone do not stop it (the API drops the ones it joined itself)', () => {
  const lanjut = student({ origin: { kind: 'lanjut' } as Student['origin'] })
  expect(by(lanjut).lanjut).toMatchObject({ ok: true, target: 'cancel_continue' })
  expect(by(lanjut, history({ classes: [{ profileId: 'p1' }] as History['classes'] })).lanjut).toMatchObject({ ok: true, target: 'cancel_continue' })
  expect(by(student({ origin: { kind: 'lanjut' } as Student['origin'], graduation: { word: 'belum_bayar' } as Student['graduation'] })).lanjut).toMatchObject({ ok: false, how: 'Urungkan lanjut program tidak bisa: program ini sudah punya data wisuda.' })
  expect(by(student()).lanjut).toBeUndefined()
  expect(by(student({ origin: { kind: 'lanjut' } as Student['origin'], cancelContinueBlocked: true })).lanjut).toMatchObject({ ok: false, how: 'Urungkan lanjut program tidak bisa: program ini sudah punya nilai, absensi, kelas kuliah yang ditambahkan sendiri atau di semester yang sudah ditutup, atau magang.' })
})

test('Tugas akhir salah diunggah: D3 with the document in; Urungkan while In house and before its nilai, else why not', () => {
  const doc = { name: 't.pdf', url: 'u', receivedOn: '2027-06-01' }
  // One grader's one part is enough to block (API NILAI_ADA); a picked dosen alone is not
  const graders = (kehadiran: number | null) => (['pembimbing', 'penguji_1', 'penguji_2'] as const).map((role) => ({ role, dosen: { id: role, name: role }, scores: { teori: role === 'penguji_2' ? kehadiran : null }, result: null }))
  const nilai = (score: number | null) => ({ weights: EXAM_WEIGHTS, graders: graders(score), average: null, done: 0 })
  const d3 = (score: number | null, o: Partial<Student> = {}) => by(student({ level: 'd3', tugasAkhir: { document: doc, nilai: nilai(score) }, ...o })).tugas_akhir
  expect(d3(null)).toMatchObject({ ok: true, target: 'magang', how: 'Pakai Urungkan unggah tugas akhir di kotak Magang.' })
  expect(d3(70)).toMatchObject({ ok: false, how: 'Urungkan unggah tugas akhir tidak bisa: nilai tugas akhirnya sudah diisi. Kosongkan dulu nilainya lewat Isi nilai.' })
  expect(d3(null, { status: 'cuti' })).toMatchObject({ ok: false, how: 'Urungkan unggah tugas akhir tidak bisa: statusnya Cuti.' })
  // No document, or no tugas akhir at all (D1, D2): nothing to offer
  expect(by(student({ level: 'd3', tugasAkhir: { document: null, nilai: null } })).tugas_akhir).toBeUndefined()
  expect(by(student({ level: 'd2', tugasAkhir: null })).tugas_akhir).toBeUndefined()
})
