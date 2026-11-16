import type { components } from '@/lib/api/schema'
import { formatRupiah, formatTanggal, formatTanggalWita } from '@/lib/format'

export type Candidate = components['schemas']['GraduationCandidate']
export type GraduationStatus = components['schemas']['GraduationStatus']
export type Round = components['schemas']['RoundSummary']
export type MyGraduation = NonNullable<components['schemas']['MyGraduation']>

export const GRADUATION_STATUS_LABELS: Record<GraduationStatus, string> = {
  belum_bayar: 'Bisa wisuda',
  sudah_bayar: 'Bisa wisuda',
  wisuda: 'Wisuda',
  tidak_ikut: 'Tidak ikut',
  sudah_diwisuda: 'Wisuda',
  menunggu: 'Bisa wisuda',
  dikeluarkan: 'Keluar wisuda',
}

/** The Wisuda page's filter chips: they tell paid from unpaid, which the four-word status doesn't. The two payment chips
 * count only students still Bisa wisuda (a paid student set Wisuda moves to that chip), so they say so. */
export const STAGE_CHIP_LABELS: Record<'belum_bayar' | 'sudah_bayar' | 'wisuda' | 'tidak_ikut' | 'sudah_diwisuda', string> = {
  belum_bayar: 'Bisa wisuda, belum bayar',
  sudah_bayar: 'Bisa wisuda, sudah bayar',
  wisuda: 'Wisuda',
  tidak_ikut: 'Tidak ikut',
  sudah_diwisuda: 'Wisuda',
}

export const ROUND_PHASE_LABELS: Record<Round['phase'], string> = { pendaftaran: 'Pendaftaran', menunggu_wisuda: 'Menunggu wisuda', selesai: 'Selesai' }

// en-CA formats as YYYY-MM-DD, so the WITA calendar date compares as text against the API's date
const witaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' })

/** Past the payment deadline, a WITA calendar date: the same rule as the API's */
export const isPastDeadline = (paymentDeadline: string, now = new Date()): boolean => witaDay.format(now) > paymentDeadline

/** A round can only be closed once its ceremony has taken place (the API holds the same rule) */
export const ceremonyPassed = (ceremonyAt: string | null, now = new Date()): boolean => !!ceremonyAt && new Date(ceremonyAt).getTime() <= now.getTime()

/** Biaya kuliah as the round table shows it */
export const tuitionText = (t: Candidate['tuition']): string =>
  t.lunas ? 'Lunas' : t.totalFee === null ? 'Belum diisi' : formatRupiah(t.outstandingBalance ?? 0)

/** The Tetapkan Wisuda confirm step: who will be set, and why each of the rest can't be (the API decides in the end) */
export function wisudaPreview(rows: Candidate[]): { ready: Candidate[]; blocked: { row: Candidate; why: string }[] } {
  const ready: Candidate[] = []
  const blocked: { row: Candidate; why: string }[] = []
  for (const row of rows) {
    const why =
      row.status !== 'belum_bayar' && row.status !== 'sudah_bayar' ? `Statusnya ${GRADUATION_STATUS_LABELS[row.status]}`
      : !row.tuition.lunas ? `Biaya kuliah belum lunas · ${tuitionText(row.tuition)}`
      : !row.feePaidAt ? 'Biaya wisuda belum dibayar'
      : null
    if (why) blocked.push({ row, why })
    else ready.push(row)
  }
  return { ready, blocked }
}

// A datetime-local input holds WITA wall time (YYYY-MM-DDTHH:mm); the API stores an instant
const witaParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const toWitaInput = (iso: string | null): string => {
  if (!iso) return ''
  const p = Object.fromEntries(witaParts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}
export const fromWitaInput = (v: string): string | null => (v ? `${v}:00+08:00` : null)

/** A WITA calendar date (the payment deadline) as people read it */
export const deadlineText = formatTanggal

/** The student portal checklist: Laporan → Biaya kuliah lunas → Bayar biaya wisuda → Terdaftar wisuda */
export function wisudaSteps(g: MyGraduation): { label: string; done: boolean; note?: string }[] {
  const registered = g.status === 'wisuda' || g.status === 'sudah_diwisuda'
  const later = g.status === 'menunggu' ? 'Gelombang berikutnya belum dibuka' : g.status === 'tidak_ikut' ? 'Di gelombang berikutnya' : undefined
  return [
    { label: 'Laporan akhir diterima', done: true, note: formatTanggalWita(g.laporanUploadedAt) },
    {
      label: 'Biaya kuliah lunas',
      done: g.tuition.lunas,
      note: g.tuition.lunas ? undefined : g.tuition.totalFee === null ? 'Belum diisi; tanyakan ke bagian keuangan' : `Sisa ${formatRupiah(g.tuition.outstandingBalance ?? 0)}`,
    },
    { label: 'Bayar biaya wisuda', done: g.feePaid, note: g.feePaid || later || !g.round ? undefined : `Batas ${deadlineText(g.round.paymentDeadline)}` },
    { label: 'Terdaftar wisuda', done: registered, note: registered ? undefined : (later ?? 'Setelah semua di atas selesai') },
  ]
}

export type BulkAction = 'tandai_bayar' | 'tandai_belum_bayar' | 'tetapkan_wisuda' | 'batalkan_wisuda' | 'tidak_ikut' | 'batalkan_tidak_ikut'
const FITS: Record<BulkAction, (c: Candidate) => boolean> = {
  tandai_bayar: (c) => (c.status === 'belum_bayar' || c.status === 'menunggu') && !c.feePaidAt,
  tandai_belum_bayar: (c) => (c.status === 'sudah_bayar' || c.status === 'menunggu') && !!c.feePaidAt,
  tetapkan_wisuda: (c) => c.status === 'belum_bayar' || c.status === 'sudah_bayar',
  batalkan_wisuda: (c) => c.status === 'wisuda',
  tidak_ikut: (c) => c.status === 'belum_bayar' || c.status === 'sudah_bayar' || c.status === 'wisuda',
  batalkan_tidak_ikut: (c) => c.status === 'tidak_ikut',
}

/** Whether an action fits one student, for the panel and the row menu: the same rule the bulk bar uses */
export const actionFits = (action: BulkAction, c: Candidate): boolean => FITS[action](c)

/** The ticked rows a bulk action reaches: only those still on screen, and only those it fits, so nothing hidden or unfitting is sent */
export const actionTargets = (onScreen: Candidate[], picked: Set<string>, action: BulkAction): Candidate[] =>
  onScreen.filter((c) => picked.has(c.id) && FITS[action](c))
