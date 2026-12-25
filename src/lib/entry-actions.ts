import type { components } from '@/lib/api/schema'
import { type Exam, type MagangState, STUDENT_STATUS_LABELS, type StudentStatus, WISUDA_WORD_LABELS, hasTugasAkhir, isAway } from './labels'
import { nilaiPassed } from './magang'
import { canCancelContinue, canContinue } from './student-form'

// What staff can do to one program entry, for every screen that offers it: the Magang list's row menu and bulk bar, and
// the student page's Magang card, steps and Syarat lulus links. Imports nothing from student-record or graduation, which
// import this.

type Student = components['schemas']['StudentSummary']

// The magang steps: the four dialogs, Luluskan, and Unggah laporan akhir, Isi nilai and D3's Unggah tugas akhir and its
// Urungkan (their own dialogs, one student at a time)
export type MagangAct = 'start' | 'finish' | 'move' | 'supervisor' | 'luluskan' | 'upload' | 'nilai' | 'upload_tugas_akhir' | 'undo_tugas_akhir'
export type WisudaAction = 'tandai_bayar' | 'hapus_tanda_bayar' | 'tidak_ikut' | 'ikutkan_gelombang' | 'batal' | 'ikutkan_wisuda'
export type EntryAction = MagangAct | WisudaAction | 'status' | 'continue' | 'cancel_continue' | 'undo_lulus' | 'alumni'
export type Act<A extends EntryAction = EntryAction> = { action: A; label: string }

const act = <A extends EntryAction>(action: A, label: string): Act<A> => ({ action, label })
const only = <T>(list: (T | false | null | undefined)[]): T[] => list.filter((x): x is T => !!x)

const MAGANG_LABELS: Record<MagangAct, string> = {
  start: 'Mulai magang',
  finish: 'Kembali dari tempat magang',
  move: 'Pindah tempat',
  supervisor: 'Ganti dosen pembimbing',
  luluskan: 'Luluskan',
  upload: 'Unggah laporan akhir',
  nilai: 'Isi nilai',
  upload_tugas_akhir: 'Unggah tugas akhir',
  undo_tugas_akhir: 'Urungkan unggah tugas akhir',
}

// Each Magang list's actions, in the order staff reach for them. Isi nilai once back (its penguji can be picked ahead), its
// parts once the laporan is in; D3's tugas akhir after that (SPI, 2026-12-01). No Mulai magang after a Kembali (the owner,
// 2026-11-19; the API refuses it too, SUDAH_KEMBALI), also not after a failed ujian laporan magang (SPI, 2026-12-05)
const BY_LIST: Record<MagangState, MagangAct[]> = {
  belum: ['start'],
  sedang: ['finish', 'move', 'supervisor', 'upload'],
  menunggu_laporan: ['upload', 'nilai'],
  tugas_akhir: ['upload_tugas_akhir', 'nilai'],
  menunggu_lunas: ['nilai', 'luluskan'],
}

// "Mulai magang lagi": after a magang that ended Berhenti
const startsAgain = (s: Pick<Student, 'magang'>) => s.magang.endedAs === 'berhenti'
// One student at a time: their own dialog, never the bulk bar
const ONE_AT_A_TIME: MagangAct[] = ['upload', 'nilai', 'upload_tugas_akhir', 'undo_tugas_akhir']

/** Whether a D3's tugas akhir document is in: every row says so (magang.tugasAkhir, SAK-37), the list's included. */
const tugasAkhirIn = (s: Pick<Student, 'magang' | 'level'>) => hasTugasAkhir(s.level) && !!s.magang.tugasAkhir

/**
 * Why Isi nilai holds an exam's parts (the dosen can be picked ahead): the API refuses them before the laporan is in
 * (LAPORAN_BELUM_ADA), and the tugas akhir's before its document is uploaded (TUGAS_AKHIR_BELUM_ADA, SAK-84)
 */
export const examBlocked = (s: Pick<Student, 'magang' | 'level'>, exam: Exam): string | null =>
  exam === 'ujian_laporan'
    ? s.magang.laporan ? null : 'Bagian nilainya diisi setelah laporan akhirnya diterima.'
    : tugasAkhirIn(s) ? null : 'Bagian nilainya diisi setelah tugas akhirnya diunggah.'

/** The magang actions for one entry, the same on the Magang list's row menu and the student's Magang card. None outside the five lists (Cuti, Keluar, Lulus, Naik program). A D3 whose tugas akhir is in (Laporan diterima) can have it replaced or taken back there. */
export function magangActions(s: Pick<Student, 'magang' | 'level'>): Act<MagangAct>[] {
  const { state } = s.magang
  if (!state) return []
  // The tugas akhir upload (and its replace, as a failed tugas akhir is redone) needs the ujian laporan magang average
  // passed, as the API (MAGANG_BELUM_LULUS): not while incomplete or 0. A D3 whose tugas akhir is in keeps its Urungkan.
  const passed = nilaiPassed(s.magang.ujianLaporan.average)
  const hasTa = state === 'menunggu_lunas' && tugasAkhirIn(s)
  const undoTa: MagangAct[] = hasTa ? [...(passed ? ['upload_tugas_akhir' as const] : []), 'undo_tugas_akhir'] : []
  const list: MagangAct[] = [...BY_LIST[state].filter((a) => a !== 'upload_tugas_akhir' || passed), ...undoTa]
  return list.map((a) => act(a, a === 'start' && startsAgain(s) ? 'Mulai magang lagi' : MAGANG_LABELS[a]))
}

/** The Magang list's bulk bar: the list's actions that work on several students at once. */
export const bulkMagangActions = (list: MagangState): Act<MagangAct>[] => BY_LIST[list].filter((a) => !ONE_AT_A_TIME.includes(a)).map((a) => act(a, MAGANG_LABELS[a]))

/** What a magang dialog for one entry starts from: its latest magang's tempat and dosen, the day its current place began, and its kelas. `again` ('berhenti' after a magang that ended so): Mulai magang then reads "Mulai magang lagi", prefilled from that magang. */
export const dialogStart = (s: Pick<Student, 'magang' | 'ojtPartner' | 'supervisor' | 'cohort'>) => ({
  again: startsAgain(s) ? ('berhenti' as const) : null,
  current: { ojtPartner: s.ojtPartner, supervisor: s.supervisor, placeSince: s.magang.placeSince, kelas: s.cohort?.name },
})

/** Perbaiki on a magang's places: the API refuses every one once the entry is Lulus or Naik program (MAGANG_LOCKED). */
export const canFixMagang = (status: StudentStatus): boolean => status !== 'lulus' && status !== 'naik_program'

export const WISUDA_ACTION_LABELS: Record<WisudaAction, string> = {
  tandai_bayar: 'Tandai sudah bayar',
  hapus_tanda_bayar: 'Hapus tanda bayar',
  tidak_ikut: 'Tidak ikut',
  ikutkan_gelombang: 'Ikutkan gelombang ini',
  batal: 'Batal wisuda',
  ikutkan_wisuda: 'Ikutkan wisuda lagi',
}

/** The wisuda actions that fit this student: the same rule the API applies. Sudah diwisuda is changed only by Koreksi kehadiran. */
export function wisudaActions(g: Pick<NonNullable<Student['graduation']>, 'word' | 'feePaid'>): WisudaAction[] {
  const { word, feePaid } = g
  if (word === 'sudah_diwisuda') return []
  // Belum bayar and Tidak ikut are words of the open gelombang, the only place a tick can be added
  const inRound = word === 'belum_bayar' || word === 'belum_lunas' || word === 'terdaftar'
  return only<WisudaAction>([
    !feePaid && (inRound || word === 'tidak_ikut') && 'tandai_bayar',
    feePaid && 'hapus_tanda_bayar',
    inRound && 'tidak_ikut',
    word === 'tidak_ikut' && 'ikutkan_gelombang',
    word !== 'batal' && 'batal',
    word === 'batal' && 'ikutkan_wisuda',
  ])
}

type Step = { main: Act[]; undo: Act[] }

// In house with the laporan in, before Lulus: the Tugas akhir and Laporan diterima lists
const laporanIn = (s: Student) => s.status === 'in_house' && (s.magang.state === 'tugas_akhir' || s.magang.state === 'menunggu_lunas')

// Why a laporan that is in can't be taken back, in the order undoLaporan refuses (magang/laporan.ts of the API), or null
function laporanBlocked(s: Student): string | null {
  if (s.magang.laporanLock === 'lulus') return 'laporan ini milik program sebelumnya yang sudah Lulus'
  if (s.magang.laporanLock === 'lanjut') return 'laporan ini masuk sebelum Lanjut program: urungkan dulu lanjut programnya'
  if (s.status !== 'in_house') return `statusnya ${STUDENT_STATUS_LABELS[s.status]}`
  if (tugasAkhirIn(s)) return 'tugas akhirnya sudah diunggah: urungkan dulu unggah tugas akhirnya'
  // done counts the dosen whose nilai is complete; one only partly filled is refused by the API, in its own words
  return s.magang.ujianLaporan.done > 0 ? 'nilai ujian laporan magangnya sudah diisi. Kosongkan dulu nilainya lewat Isi nilai' : null
}

// Why a Lulus can't be taken back, in the order lulusUndoRefusal refuses (graduation/join.ts of the API), or null
function lulusBlocked(s: Student, g: NonNullable<Student['graduation']>): string | null {
  if (g.lulusVia === 'unggah' && s.magang.laporanLock === 'lulus') return laporanBlocked(s)
  if (g.lastRoundName) return `ia sudah tercatat di ${g.lastRoundName}, yang sudah ditutup`
  if (s.hasLaterProgram) return 'ia sudah Lanjut program: urungkan dulu lanjut programnya dari data program yang baru'
  if (s.alumni) return 'status alumninya sudah diisi: hapus dulu status alumninya'
  if (g.feePaid) return 'biaya wisudanya sudah ditandai bayar: hapus tanda bayarnya dulu di halaman Wisuda'
  if (g.word === 'tidak_ikut') return `ia sedang Tidak ikut di ${g.roundName ?? 'gelombang ini'}: pilih Ikutkan gelombang ini dulu di halaman Wisuda`
  // The API would take this one; the page asks for the wisuda step to be taken back first, as for the ones above
  if (g.word === 'batal') return 'wisudanya Batal: pilih Ikutkan wisuda lagi dulu di halaman Wisuda'
  if (!['belum_bayar', 'belum_lunas', 'menunggu'].includes(g.word)) return `ia sudah tercatat ${WISUDA_WORD_LABELS[g.word]} di gelombang wisuda`
  // UNDO_NOMOR_SERTIFIKAT (SAK-54)
  return s.certificateGiven ? 'No Sertifikatnya sudah diberikan saat transkripnya diunduh. Minta Admin Sistem menarik nomor itu lewat Tarik kembali nomor di Pengaturan dokumen dulu' : null
}

/**
 * The Urungkan that takes back a Lulus, or a laporan still waiting for one, with what is in its way (null: nothing the page
 * knows of). Null when there is neither. The page's link and Perbaiki kesalahan both ask here, so they never disagree.
 */
export function undoLulus(s: Student): { label: 'Urungkan lulus' | 'Urungkan unggah laporan'; blocked: string | null } | null {
  const g = s.graduation
  if (s.status === 'lulus') return g && { label: g.lulusVia === 'luluskan' ? 'Urungkan lulus' : 'Urungkan unggah laporan', blocked: lulusBlocked(s, g) }
  // Cuti or Keluar since the laporan came in: no list has the student, and the laporan stays until they are back
  return laporanIn(s) || (isAway(s.status) && s.magang.laporan) ? { label: 'Urungkan unggah laporan', blocked: laporanBlocked(s) } : null
}

/** The student page's steps: each step's buttons and quiet undo links, and the action each unmet Syarat lulus line links to. */
export function recordActions(s: Student): { perkuliahan: Step; wisuda: Step; alumni: Step; syarat: Partial<Record<'magang' | 'laporan' | 'nilai' | 'tugasAkhir', Act<MagangAct>>> } {
  const g = s.graduation
  const undo = undoLulus(s)
  const magang = magangActions(s)
  const start = magang.find((a) => a.action === 'start')
  const upload = magang.find((a) => a.action === 'upload')
  const nilai = magang.find((a) => a.action === 'nilai')
  const tugasAkhir = magang.find((a) => a.action === 'upload_tugas_akhir')
  return {
    perkuliahan: {
      main: only([
        // The laporan itself is given on the Magang card; here only a file replaced once it is in: a revised one before Lulus
        // (the API takes it while In house), or a graduate's wrong PDF or one lost in Drive. Not for Batal wisuda, where
        // Ikutkan wisuda lagi brings the student back.
        // Not a laporan carried from a Lulus D2: that one changes only on the D2's page (LAPORAN_TERKUNCI, SAK-84)
        (g ? g.word !== 'batal' : laporanIn(s)) && s.magang.laporanLock !== 'lulus' && act('upload', 'Ganti laporan'),
        // A Lulus D3's tugas akhir file, wrong or lost in Drive: the API takes a new one (ganti_file), on the same terms (SAK-76)
        s.status === 'lulus' && g && g.word !== 'batal' && tugasAkhirIn(s) && act('upload_tugas_akhir', 'Ganti tugas akhir'),
        s.status !== 'lulus' && s.status !== 'naik_program' && act('status', 'Ubah status perkuliahan'),
        canContinue(s) && act('continue', 'Lanjut program'),
      ]),
      undo: only([
        // cancelContinueBlocked: the API would refuse (CONTINUE_IN_USE); Perbaiki kesalahan says why
        canCancelContinue(s) && !s.cancelContinueBlocked && act('cancel_continue', 'Urungkan lanjut program…'),
        // Only while nothing is in its way; Perbaiki kesalahan says what is
        undo && !undo.blocked && act('undo_lulus', `${undo.label}…`),
      ]),
    },
    wisuda: { main: g ? wisudaActions(g).map((a) => act(a, WISUDA_ACTION_LABELS[a])) : [], undo: [] },
    alumni: { main: s.status === 'lulus' ? [act('alumni', 'Ubah status alumni')] : [], undo: [] },
    // Magang is unmet only while Belum magang (or repeating it), the laporan only while Training or back without it, a nilai
    // while back: exactly when these are offered
    syarat: { ...(start && { magang: start }), ...(upload && { laporan: upload }), ...(nilai && { nilai }), ...(tugasAkhir && { tugasAkhir }) },
  }
}
