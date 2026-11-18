import type { Student } from '@/features/students/student-table'
import type { components } from '@/lib/api/schema'
import { formatRupiah, formatTanggal } from './format'
import { waitingText } from './graduation'
import { paymentState } from './payment'
import { ALUMNI_STATUS_LABELS, ALUMNI_TONES, LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS, WISUDA_WORD_LABELS, WISUDA_WORD_TONES, type Level } from './labels'

export type SyaratLine = { key: 'magang' | 'biaya_kuliah' | 'laporan' | 'biaya_wisuda'; mark: 'done' | 'todo' | 'running'; text: string }

export type RecordStep = {
  key: 'perkuliahan' | 'wisuda' | 'alumni'
  title: string
  started: boolean
  status?: string
  tone?: string
  date?: string
  lines: string[]
  // Syarat lulus (only while In house or Training) or, on the Wisuda step, what a gelombang needs
  checklist?: SyaratLine[]
}

const sejak = (date: string | null) => (date ? `sejak ${formatTanggal(date)}` : undefined)

const BIAYA_TODO: Record<ReturnType<typeof paymentState>, (s: Student) => string> = {
  tidak_tersedia: () => 'Biaya kuliah · data pembayaran tidak ada di kasir',
  belum_diisi: () => 'Biaya kuliah · total bayar belum diisi di kasir',
  lunas: () => 'Biaya kuliah lunas',
  belum_lunas: (s) => `Biaya kuliah belum lunas · sisa ${formatRupiah(s.outstandingBalance ?? 0)}`,
}

/** What a student needs before Lulus, in the order it happens (spec §5.5). Magang is a running dot, not a tick, until it is back; the laporan comes last. */
export function syaratLulus(s: Student): SyaratLine[] {
  const laporan = s.magang.laporan
  // Magang counts once the laporan is in (spec §5.5); until then, also after Kembali, it is a neutral dot
  const magang: SyaratLine =
    s.status === 'lulus' || laporan
      ? { key: 'magang', mark: 'done', text: 'Magang' }
      : s.magang.state === 'sedang'
        ? { key: 'magang', mark: 'running', text: `Sedang magang${s.ojtPartner ? ` di ${s.ojtPartner.name}` : ''}` }
        : s.magang.state === 'menunggu_laporan'
          ? { key: 'magang', mark: 'running', text: `Kembali${s.magang.endedOn ? ` ${formatTanggal(s.magang.endedOn)}` : ''} · menunggu laporan akhir` }
          : { key: 'magang', mark: 'todo', text: 'Belum magang' }
  return [magang, biayaKuliah(s), laporanLine(s)]
}

const biayaKuliah = (s: Student): SyaratLine => ({ key: 'biaya_kuliah', mark: paymentState(s) === 'lunas' ? 'done' : 'todo', text: BIAYA_TODO[paymentState(s)](s) })
const laporanLine = (s: Student): SyaratLine =>
  s.magang.laporan ? { key: 'laporan', mark: 'done', text: `Laporan akhir diterima ${formatTanggal(s.magang.laporan.receivedOn)}` } : { key: 'laporan', mark: 'todo', text: 'Laporan akhir belum diunggah' }

function perkuliahan(s: Student): RecordStep {
  const checklist = s.status === 'in_house' || s.status === 'training' ? syaratLulus(s) : []
  return {
    key: 'perkuliahan',
    title: 'Perkuliahan',
    started: true,
    status: STUDENT_STATUS_LABELS[s.status],
    tone: STATUS_TONES[s.status],
    // Lulus is a day that happened; the other statuses are "since"
    date: s.status === 'lulus' ? (s.statusSince ? formatTanggal(s.statusSince) : undefined) : sejak(s.statusSince),
    // The reason only comes with Cuti and Keluar; those and Naik program (a closed entry) have no checklist
    lines: s.statusReason ? [s.statusReason] : [],
    checklist,
  }
}

function wisuda(s: Student): RecordStep {
  const g = s.graduation
  if (!g) return { key: 'wisuda', title: 'Wisuda', started: false, status: undefined, lines: ['Belum — dimulai setelah Lulus'] }
  return {
    key: 'wisuda',
    title: 'Wisuda',
    started: true,
    status: WISUDA_WORD_LABELS[g.word],
    tone: WISUDA_WORD_TONES[g.word],
    // A waiting student's sentence is the one the staff panel reads (it names the gelombang); the others name their gelombang and the reason staff wrote
    lines: (g.word === 'menunggu'
      ? [waitingText({ waitingBecause: g.waitingBecause, lastRoundName: g.lastRoundName, tidakIkutReason: g.reason })]
      : [g.roundName, g.word === 'tidak_ikut' && g.reason && `Alasan: ${g.reason}`, g.word === 'batal' && g.batalReason && `Alasan: ${g.batalReason}`]
    ).filter((l): l is string => !!l),
    // The three things a gelombang asks for (spec §6.6)
    checklist: [laporanLine(s), { key: 'biaya_wisuda', mark: g.feePaid ? 'done' : 'todo', text: g.feePaid ? 'Biaya wisuda sudah dibayar' : 'Biaya wisuda belum dibayar' }, biayaKuliah(s)],
  }
}

function alumni(s: Student): RecordStep {
  const a = s.alumni
  if (!a) return { key: 'alumni', title: 'Alumni', started: false, lines: [s.status === 'lulus' ? 'Belum' : 'Belum — dimulai setelah Lulus'] }
  return {
    key: 'alumni',
    title: 'Alumni',
    started: true,
    status: ALUMNI_STATUS_LABELS[a.status],
    tone: ALUMNI_TONES[a.status],
    date: sejak(a.since),
    lines: a.workplace ? [a.workplace] : [],
  }
}

// 'D1', 'D1 dan D2', 'D1, D2 dan D3'
export const levelsLabel = (levels: readonly Level[]): string => {
  const names = levels.map((l) => LEVEL_LABELS[l])
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} dan ${names[names.length - 1]}`
}

type Period = components['schemas']['StudentHistory']['periods'][number]

/** One Riwayat status line: "Cuti · 3 Mar 2026 · alasan: sakit · dicatat Bu Ayu". An imported first period may have no day. */
export const periodLine = (p: Pick<Period, 'status' | 'startedOn' | 'reason' | 'by'>): string =>
  [STUDENT_STATUS_LABELS[p.status], p.startedOn ? formatTanggal(p.startedOn) : 'tanggal belum diketahui', p.reason && `alasan: ${p.reason}`, p.by && `dicatat ${p.by}`].filter(Boolean).join(' · ')

export type WisudaAction = 'tandai_bayar' | 'hapus_tanda_bayar' | 'tidak_ikut' | 'ikutkan_gelombang' | 'batal' | 'ikutkan_wisuda'
export const WISUDA_ACTION_LABELS: Record<WisudaAction, string> = {
  tandai_bayar: 'Tandai sudah bayar',
  hapus_tanda_bayar: 'Hapus tanda bayar',
  tidak_ikut: 'Tidak ikut',
  ikutkan_gelombang: 'Ikutkan gelombang ini',
  batal: 'Batal wisuda',
  ikutkan_wisuda: 'Ikutkan wisuda lagi',
}

// What a wisuda action says it did, for the toast that carries its Urungkan; `n` is a name or "3 mahasiswa"
export const WISUDA_DONE: Record<WisudaAction, (name: string) => string> = {
  tandai_bayar: (n) => `Biaya wisuda ${n} ditandai sudah dibayar`,
  hapus_tanda_bayar: (n) => `Tanda bayar wisuda ${n} dihapus`,
  tidak_ikut: (n) => `${n} tidak ikut gelombang ini`,
  ikutkan_gelombang: (n) => `${n} ikut gelombang ini lagi`,
  batal: (n) => `Wisuda ${n} dibatalkan`,
  ikutkan_wisuda: (n) => `${n} diikutkan wisuda lagi`,
}
/** The wisuda actions that fit this student: the same rule the API applies (spec §6.3). Sudah diwisuda is changed only by Koreksi kehadiran. */
export function wisudaActions(g: Pick<NonNullable<Student['graduation']>, 'word' | 'feePaid'>): WisudaAction[] {
  const { word, feePaid } = g
  if (word === 'sudah_diwisuda') return []
  // Belum bayar and Tidak ikut are words of the open gelombang, the only place a tick can be added
  const inRound = word === 'belum_bayar' || word === 'belum_lunas' || word === 'terdaftar'
  return [
    !feePaid && (inRound || word === 'tidak_ikut') && 'tandai_bayar',
    feePaid && 'hapus_tanda_bayar',
    inRound && 'tidak_ikut',
    word === 'tidak_ikut' && 'ikutkan_gelombang',
    word !== 'batal' && 'batal',
    word === 'batal' && 'ikutkan_wisuda',
  ].filter((a): a is WisudaAction => !!a)
}

export const recordSteps = (s: Student): [RecordStep, RecordStep, RecordStep] => [perkuliahan(s), wisuda(s), alumni(s)]
