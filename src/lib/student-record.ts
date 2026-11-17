import type { Student } from '@/features/students/student-table'
import { formatRupiah, formatTanggal, formatTanggalWita } from './format'
import { paymentState } from './payment'
import { ALUMNI_STATUS_LABELS, ALUMNI_TONES, LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS, WISUDA_STATUS_LABELS, WISUDA_TONES, type Level } from './labels'

export type SyaratItem = { key: 'magang' | 'biaya' | 'laporan'; label: string; state: 'met' | 'open' | 'blocking'; next?: string }

export type RecordStep = {
  key: 'perkuliahan' | 'wisuda' | 'alumni'
  title: string
  started: boolean
  status?: string
  tone?: string
  date?: string
  lines: string[]
  // Syarat lulus, only while In house or Training; the screen makes a blocking one stand out
  checklist?: SyaratItem[]
}

// What a student needs before Lulus, in the order it happens; the API checks the first two before it takes a laporan
export const SYARAT_LULUS: { key: SyaratItem['key']; label: string; met: (s: Student) => boolean }[] = [
  { key: 'magang', label: 'Magang', met: (s) => s.status === 'lulus' || s.magang.state === 'sedang' || s.magang.state === 'menunggu_laporan' },
  { key: 'biaya', label: 'Biaya kuliah lunas', met: (s) => paymentState(s) === 'lunas' },
  // The API gives a graduation record only to a student with a laporan
  { key: 'laporan', label: 'Laporan akhir', met: (s) => s.graduation !== null },
]

const sejak = (date: string | null) => (date ? `sejak ${formatTanggal(date)}` : undefined)

const BIAYA_NEXT: Record<ReturnType<typeof paymentState>, (s: Student) => string> = {
  tidak_tersedia: () => 'Data pembayaran tidak ada di kasir',
  belum_diisi: () => 'Total bayar belum diisi di kasir',
  lunas: () => '',
  belum_lunas: (s) => `sisa ${formatRupiah(s.outstandingBalance ?? 0)}`,
}

// Where an unmet item points; Biaya is a blocker only while Training, when the laporan step is waiting on it
function syaratItem(s: Student, y: (typeof SYARAT_LULUS)[number]): SyaratItem {
  const { key, label } = y
  if (y.met(s)) return { key, label, state: 'met' }
  const inHouse = s.status === 'in_house'
  if (key === 'biaya') return { key, label, state: s.status === 'training' ? 'blocking' : 'open', next: BIAYA_NEXT[paymentState(s)](s) }
  if (!inHouse) return { key, label, state: 'open' }
  return { key, label, state: 'open', next: key === 'magang' ? 'mulai di kartu Magang' : 'diunggah saat Training' }
}

function perkuliahan(s: Student): RecordStep {
  const checklist = s.status === 'in_house' || s.status === 'training' ? SYARAT_LULUS.map((y) => syaratItem(s, y)) : []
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
  if (!g) {
    return { key: 'wisuda', title: 'Wisuda', started: false, status: undefined, lines: [s.status === 'lulus' ? 'Tidak ada data wisuda' : 'Belum — dimulai setelah Lulus'] }
  }
  const skipped = g.skipped.map((k) => `Tidak ikut di ${k.roundName}${k.reason ? `: ${k.reason}` : ''}`)
  const lines: Record<typeof g.wisudaStatus, (string | null)[]> = {
    bisa_wisuda: [g.roundName ?? 'Menunggu gelombang berikutnya', g.feePaid ? 'Biaya wisuda sudah dibayar' : 'Biaya wisuda belum dibayar'],
    wisuda: [g.roundName, g.ceremonyAt ? null : 'Tanggal upacara menyusul'],
    tidak_ikut: [g.roundName, g.reason],
    // The tick is kept while the student is out, and counts again if they come back
    keluar_wisuda: [g.reason, g.feePaid ? 'Biaya wisuda sudah dibayar' : null],
  }
  return {
    key: 'wisuda',
    title: 'Wisuda',
    started: true,
    status: WISUDA_STATUS_LABELS[g.wisudaStatus],
    tone: WISUDA_TONES[g.wisudaStatus],
    date: g.wisudaStatus === 'wisuda' && g.ceremonyAt ? formatTanggalWita(g.ceremonyAt) : undefined,
    lines: [...lines[g.wisudaStatus], ...skipped].filter((l): l is string => !!l),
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

export const recordSteps = (s: Student): [RecordStep, RecordStep, RecordStep] => [perkuliahan(s), wisuda(s), alumni(s)]
