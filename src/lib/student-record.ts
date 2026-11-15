import type { Student } from '@/features/students/student-table'
import { formatTanggal, formatTanggalWita } from './format'
import { ALUMNI_STATUS_LABELS, ALUMNI_TONES, STATUS_TONES, STUDENT_STATUS_LABELS, WISUDA_STATUS_LABELS, WISUDA_TONES } from './labels'

export type RecordStep = {
  key: 'perkuliahan' | 'wisuda' | 'alumni'
  title: string
  started: boolean
  status?: string
  tone?: string
  date?: string
  lines: string[]
  // Syarat lulus, each met or not, so the screen can make the missing one stand out
  checklist?: { label: string; met: boolean }[]
}

// What a student needs before Lulus, in the order it happens; the API checks the first two before it takes a laporan
export const SYARAT_LULUS: { label: string; met: (s: Student) => boolean }[] = [
  { label: 'Magang', met: (s) => s.status === 'training' || s.status === 'lulus' },
  { label: 'Biaya kuliah lunas', met: (s) => s.totalFee !== null && s.outstandingBalance === 0 },
  // The API gives a graduation record only to a student with a laporan
  { label: 'Laporan akhir', met: (s) => s.graduation !== null },
]

const sejak = (date: string | null) => (date ? `sejak ${formatTanggal(date)}` : undefined)

function perkuliahan(s: Student): RecordStep {
  const checklist = s.status === 'cuti' || s.status === 'keluar' || s.status === 'naik_program' ? [] : SYARAT_LULUS.map((y) => ({ label: y.label, met: y.met(s) }))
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
  if (!a) return { key: 'alumni', title: 'Alumni', started: false, lines: ['Belum'] }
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

export const recordSteps = (s: Student): [RecordStep, RecordStep, RecordStep] => [perkuliahan(s), wisuda(s), alumni(s)]
