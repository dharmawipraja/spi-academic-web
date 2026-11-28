import type { components } from '@/lib/api/schema'
import type { MagangState, StudentStatus } from './labels'
import { NILAI_LULUS } from './magang'
import { canCancelContinue, canContinue } from './student-form'

// What staff can do to one program entry, for every screen that offers it: the Magang list's row menu and bulk bar, and
// the student page's Magang card, steps and Syarat lulus links. Imports nothing from student-record or graduation, which
// import this.

type Student = components['schemas']['StudentSummary']

// The magang steps: the four dialogs, Luluskan, and Unggah laporan akhir and Isi nilai (their own dialogs, one student at a time)
export type MagangAct = 'start' | 'finish' | 'move' | 'supervisor' | 'luluskan' | 'upload' | 'nilai'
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
}

// Each Magang list's actions, in the order staff reach for them. The nilai magang can go in once back, the nilai tugas
// akhir once the laporan is in. No Mulai magang after a Kembali (the owner, 2026-11-19; the API refuses it too,
// SUDAH_KEMBALI) unless its nilai magang failed: then the student repeats it (the owner, 2026-11-28)
const BY_LIST: Record<MagangState, MagangAct[]> = {
  belum: ['start'],
  sedang: ['finish', 'move', 'supervisor', 'upload'],
  menunggu_laporan: ['upload', 'nilai'],
  menunggu_lunas: ['nilai', 'luluskan'],
}

// "Mulai magang lagi": after a magang that ended Berhenti, or one back with a failed nilai magang
const startsAgain = (s: Pick<Student, 'magang'>) => s.magang.endedAs === 'berhenti' || repeats(s)
const repeats = (s: Pick<Student, 'magang'>) => s.magang.endedAs === 'kembali' && s.magang.magangScore !== null && s.magang.magangScore < NILAI_LULUS
// One student at a time: their own dialog, never the bulk bar
const ONE_AT_A_TIME: MagangAct[] = ['upload', 'nilai']

/** The magang actions for one entry, the same on the Magang list's row menu and the student's Magang card. None outside the four lists (Cuti, Keluar, Lulus, Naik program). */
export function magangActions(s: Pick<Student, 'magang'>): Act<MagangAct>[] {
  const { state } = s.magang
  if (!state) return []
  const list: MagangAct[] = repeats(s) ? ['start', 'nilai'] : BY_LIST[state]
  return list.map((a) => act(a, a === 'start' && startsAgain(s) ? 'Mulai magang lagi' : MAGANG_LABELS[a]))
}

/** The Magang list's bulk bar: the list's actions that work on several students at once. */
export const bulkMagangActions = (list: MagangState): Act<MagangAct>[] => BY_LIST[list].filter((a) => !ONE_AT_A_TIME.includes(a)).map((a) => act(a, MAGANG_LABELS[a]))

/** What a magang dialog for one entry starts from: its latest magang's tempat and dosen, the day its current place began, and its kelas. `again` after a Berhenti: Mulai magang then reads "Mulai magang lagi", prefilled from that magang. */
export const dialogStart = (s: Pick<Student, 'magang' | 'ojtPartner' | 'supervisor' | 'cohort'>) => ({
  again: startsAgain(s),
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

/** The wisuda actions that fit this student: the same rule the API applies (spec §6.3). Sudah diwisuda is changed only by Koreksi kehadiran. */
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

/** The student page's steps: each step's buttons and quiet undo links, and the action each unmet Syarat lulus line links to. */
export function recordActions(s: Student): { perkuliahan: Step; wisuda: Step; alumni: Step; syarat: Partial<Record<'magang' | 'laporan' | 'nilai', Act<MagangAct>>> } {
  const g = s.graduation
  // Urungkan only while nothing downstream has happened: not in a gelombang's result, fee unpaid, no Status alumni, no later program
  const undoable = s.status === 'lulus' && ['belum_bayar', 'belum_lunas', 'menunggu'].includes(g?.word ?? '') && !g?.feePaid && !s.alumni && !s.hasLaterProgram
  const magang = magangActions(s)
  const start = magang.find((a) => a.action === 'start')
  const upload = magang.find((a) => a.action === 'upload')
  const nilai = magang.find((a) => a.action === 'nilai')
  return {
    perkuliahan: {
      main: only([
        // The laporan itself is given on the Magang card; here only a file replaced for a graduate (the wrong PDF, or one lost in Drive).
        // Not for Batal wisuda, where Ikutkan wisuda lagi brings the student back.
        g && g.word !== 'batal' && act('upload', 'Ganti laporan'),
        s.status !== 'lulus' && s.status !== 'naik_program' && act('status', 'Ubah status perkuliahan'),
        canContinue(s) && act('continue', 'Lanjut program'),
      ]),
      undo: only([
        canCancelContinue(s) && act('cancel_continue', 'Urungkan lanjut program…'),
        g && undoable && act('undo_lulus', g.lulusVia === 'luluskan' ? 'Urungkan lulus…' : 'Urungkan unggah laporan…'),
        // The laporan on the wrong student, before any Lulus: since 2026-11-28 every upload lands here (the API refuses
        // while a nilai stands, and says to empty it first)
        s.status === 'in_house' && s.magang.state === 'menunggu_lunas' && act('undo_lulus', 'Urungkan unggah laporan…'),
      ]),
    },
    wisuda: { main: g ? wisudaActions(g).map((a) => act(a, WISUDA_ACTION_LABELS[a])) : [], undo: [] },
    alumni: { main: s.status === 'lulus' ? [act('alumni', 'Ubah status alumni')] : [], undo: [] },
    // Magang is unmet only while Belum magang (or repeating it), the laporan only while Training or back without it, a nilai
    // while back: exactly when these are offered
    syarat: { ...(start && { magang: start }), ...(upload && { laporan: upload }), ...(nilai && { nilai }) },
  }
}
