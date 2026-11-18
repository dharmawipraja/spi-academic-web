import type { components } from '@/lib/api/schema'
import { formatRupiah, formatTanggal } from '@/lib/format'
import { WISUDA_WORDS } from '@/lib/labels'
import { namesLine } from '@/lib/magang'
import { type WisudaAction, wisudaActions } from '@/lib/student-record'

export type Candidate = components['schemas']['GraduationCandidate']
export type Round = components['schemas']['RoundSummary']
export type AttendanceRow = components['schemas']['AttendanceRow']
export type AttendanceSheet = components['schemas']['AttendanceSheet']
export type CloseResult = components['schemas']['RoundCloseResult']
export type MyGraduation = NonNullable<components['schemas']['MyGraduation']>

// en-CA formats as YYYY-MM-DD, so the WITA calendar date compares as text against the API's date
const witaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' })

/** Past Pendaftaran tutup, a WITA calendar date: the same rule as the API's */
export const isPastDeadline = (registrationClosesOn: string, now = new Date()): boolean => witaDay.format(now) > registrationClosesOn

/** A round can only be closed once its ceremony has taken place (the API holds the same rule) */
export const ceremonyPassed = (ceremonyAt: string | null, now = new Date()): boolean => !!ceremonyAt && new Date(ceremonyAt).getTime() <= now.getTime()

// A datetime-local input holds WITA wall time (YYYY-MM-DDTHH:mm); the API stores an instant
const witaParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const toWitaInput = (iso: string | null): string => {
  if (!iso) return ''
  const p = Object.fromEntries(witaParts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}
export const fromWitaInput = (v: string): string | null => (v ? `${v}:00+08:00` : null)

/** A WITA calendar date (Pendaftaran tutup) as people read it */
export const deadlineText = formatTanggal

/** One rule decides which wisuda actions fit a student, for the panel, the bulk bar and the student page: `wisudaActions` (spec §6.3). */
export const actionFits = (action: WisudaAction, c: Pick<Candidate, 'word' | 'feePaidAt'>): boolean => wisudaActions({ word: c.word, feePaid: !!c.feePaidAt }).includes(action)

const parts = (iso: string, o: Intl.DateTimeFormatOptions) => Object.fromEntries(new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', hourCycle: 'h23', ...o }).formatToParts(new Date(iso)).map((p) => [p.type, p.value]))
/** "20 Apr", in WITA */
const dayMonth = (iso: string) => {
  const p = parts(iso, { day: 'numeric', month: 'short' })
  return `${p.day} ${p.month}`
}
/** "09.00", in WITA */
const clock = (iso: string) => {
  const p = parts(iso, { hour: '2-digit', minute: '2-digit' })
  return `${p.hour}.${p.minute}`
}

/** The phase's one sentence (spec §6.3) and, once the ceremony has passed, its main button. */
export function phaseLine(r: Round): { text: string; action?: 'tutup' } {
  const { counts } = r
  const belumBayar = counts.belum_bayar > 0 ? ` ${counts.belum_bayar} belum bayar.` : ''
  switch (r.phase) {
    case 'pendaftaran_dibuka':
      return { text: `Laporan yang masuk sampai ${dayMonth(`${r.registrationClosesOn}T00:00:00+08:00`)} ikut gelombang ini.${belumBayar}` }
    case 'pendaftaran_ditutup': {
      if (!r.ceremonyAt) return { text: `Upacara diumumkan menyusul.${belumBayar}` }
      const day = parts(r.ceremonyAt, { weekday: 'short' }).weekday
      return { text: `Upacara ${day} ${dayMonth(r.ceremonyAt)}, ${clock(r.ceremonyAt)} WITA${r.location ? ` · ${r.location}` : ''}.${belumBayar}` }
    }
    case 'upacara_lewat':
      return { text: 'Upacara sudah lewat. Catat kehadiran untuk menutup gelombang.', action: 'tutup' }
    case 'selesai':
      return { text: `Ditutup${r.closedAt ? ` ${dayMonth(r.closedAt)}` : ''}: ${counts.sudah_diwisuda} diwisuda, ${counts.tidak_hadir + counts.tidak_ikut} menunggu gelombang berikutnya.` }
  }
}

/** `https://wa.me/62…` from a stored No HP, which starts with 0 or 62 (a + or spaces are tolerated). */
export function whatsappUrl(phone: string | null): string | undefined {
  const digits = phone?.replace(/\D/g, '')
  if (!digits) return undefined
  return `https://wa.me/${digits.startsWith('62') ? digits : `62${digits.replace(/^0/, '')}`}`
}

/** Why a waiting student waits, in the API's own reasons (spec §6.2). */
export function waitingText(c: Pick<Candidate, 'waitingBecause' | 'lastRoundName' | 'tidakIkutReason'>): string {
  switch (c.waitingBecause) {
    case 'lulus_setelah_tutup':
      return 'Lulus setelah Pendaftaran tutup'
    case 'tidak_ikut':
      return `Tidak ikut ${c.lastRoundName ?? 'gelombang sebelumnya'}${c.tidakIkutReason ? ` (${c.tidakIkutReason})` : ''}`
    case 'tidak_hadir':
      return `Tidak hadir di ${c.lastRoundName ?? 'gelombang sebelumnya'}`
    case 'belum_ada_gelombang':
      return 'Belum ada gelombang'
    default:
      return ''
  }
}

// A closed gelombang filters and exports by its entries' outcome. Hadir is the API's `sudah_diwisuda` (`?word=hadir` answers 400).
export const CLOSED_CHIPS = [
  { word: 'sudah_diwisuda', label: 'Diwisuda' },
  { word: 'tidak_hadir', label: 'Tidak hadir' },
  { word: 'tidak_ikut', label: 'Tidak ikut' },
] as const
export type ClosedWord = (typeof CLOSED_CHIPS)[number]['word']
export const closedWordOf = (c: Pick<Candidate, 'outcome'>): ClosedWord | undefined => (c.outcome === 'hadir' ? 'sudah_diwisuda' : c.outcome ?? undefined)
export function closedOutcomeText(c: Pick<Candidate, 'outcome' | 'tidakIkutReason'>): string {
  if (c.outcome === 'hadir') return 'Diwisuda'
  if (c.outcome === 'tidak_hadir') return 'Tidak hadir'
  if (c.outcome === 'tidak_ikut') return c.tidakIkutReason ? `Tidak ikut: ${c.tidakIkutReason}` : 'Tidak ikut'
  return '–'
}

export type LaporanPreview = components['schemas']['LaporanPreview']
type LaporanOutcome = LaporanPreview['outcome']

/** The one line saying what the upload will do, read from the API's preview (spec §6.8). */
export function laporanPreviewLine(name: string, p: Pick<LaporanPreview, 'outcome' | 'roundName' | 'sisa'>): string {
  switch (p.outcome) {
    case 'lulus_gelombang':
      return `${name} Lulus dan masuk ${p.roundName}`
    case 'lulus_menunggu':
      return `${name} Lulus dan menunggu gelombang berikutnya`
    case 'belum_lunas':
      return `Laporan disimpan. ${name} Lulus setelah biaya kuliah lunas${p.sisa === null ? '' : ` (sisa ${formatRupiah(p.sisa)})`}.`
    case 'ganti_file':
      return `Laporan diganti. Status ${name} tidak berubah.`
  }
}

export const laporanButton = (name: string, outcome: LaporanOutcome): string =>
  outcome === 'ganti_file' ? 'Ganti laporan' : outcome === 'belum_lunas' ? 'Unggah laporan' : `Unggah dan luluskan ${name}`

/** Which field an upload refusal is about, so its message sits next to it. */
export const laporanErrorField = (code: string): 'student' | 'file' | 'returnedOn' | 'general' =>
  code === 'BEFORE_MAGANG_START' || code === 'TANGGAL_KEMBALI_BUKAN_TRAINING'
    ? 'returnedOn'
    : code === 'FILE_TOO_LARGE' || code === 'FILE_TYPE_NOT_ALLOWED'
      ? 'file'
      : ['MAGANG_REQUIRED', 'NOT_STUDYING', 'STUDENT_NOT_FOUND'].includes(code)
        ? 'student'
        : 'general' // unknown, network and 500 errors: shown above the buttons, never a block

export const CANDIDATE_SORTS = ['nim', 'name', 'status'] as const
export type CandidateSort = (typeof CANDIDATE_SORTS)[number]

/** A list's rows after the search box, the chip and the sort (the API sends a whole gelombang at once, about 200 rows). The chip of a closed gelombang is one of CLOSED_CHIPS. */
export function visibleCandidates(rows: Candidate[], o: { q?: string; word?: string; closed?: boolean; sort?: CandidateSort; dir?: 'asc' | 'desc' }): Candidate[] {
  const q = o.q?.trim().toLowerCase()
  const out = rows.filter((c) => (!q || c.name.toLowerCase().includes(q) || c.nim.toLowerCase().includes(q)) && (!o.word || (o.closed ? closedWordOf(c) : c.word) === o.word))
  const key = (c: Candidate) => (o.sort === 'name' ? c.name.toLowerCase() : o.sort === 'status' ? WISUDA_WORDS.indexOf(c.word) : c.nim)
  const sign = o.dir === 'desc' ? -1 : 1
  return out.sort((a, b) => {
    const [x, y] = [key(a), key(b)]
    return (x < y ? -1 : x > y ? 1 : 0) * sign
  })
}

/** The reason the API writes when closing turns a Biaya kuliah belum lunas student into Tidak ikut; Koreksi kehadiran matches on it. */
const BELUM_LUNAS_REASON = 'biaya kuliah belum lunas'

/** Koreksi kehadiran applies to Hadir, Tidak hadir and that automatic Tidak ikut; the API refuses the rest. */
export const canFixAttendance = (c: Pick<Candidate, 'outcome' | 'tidakIkutReason'>): boolean => c.outcome === 'hadir' || c.outcome === 'tidak_hadir' || (c.outcome === 'tidak_ikut' && c.tidakIkutReason === BELUM_LUNAS_REASON)

/** The live numbers of the attendance page: Terdaftar rows are Hadir when ticked and Tidak hadir when not; every row that cannot attend is Tidak ikut. */
export function attendanceCounts(rows: AttendanceRow[], ticked: Set<string>): { hadir: number; tidakHadir: number; tidakIkut: number } {
  const n = { hadir: 0, tidakHadir: 0, tidakIkut: 0 }
  for (const r of rows) r.canAttend ? (ticked.has(r.id) ? n.hadir++ : n.tidakHadir++) : n.tidakIkut++
  return n
}

/** What a row of the attendance page says besides the name (spec §6.4). */
export function attendanceNote(r: Pick<AttendanceRow, 'note' | 'reason' | 'sisa'>): string {
  switch (r.note) {
    case 'bayar_setelah_upacara':
      return 'Terdaftar · dicatat bayar setelah upacara'
    case 'gabung_setelah_upacara':
      return 'Terdaftar · masuk gelombang setelah upacara'
    case 'belum_lunas':
      return `Biaya kuliah belum lunas${r.sisa === null ? '' : ` (sisa ${formatRupiah(r.sisa)})`} · tidak bisa ditandai hadir. Menjadi Tidak ikut.`
    case 'belum_bayar':
      return 'Belum bayar · menjadi Tidak ikut (belum bayar biaya wisuda)'
    case 'tidak_ikut':
      return r.reason ? `Tidak ikut: ${r.reason}` : 'Tidak ikut'
    default:
      return 'Terdaftar'
  }
}

/** The confirm's sentence (spec §6.4): the no-shows by name, and the two Alumni groups counted apart. */
export function closeSentence(o: { diwisuda: number; tidakHadir: string[]; menunggu: number; alumni: number; alumniBatal: number }): string {
  const noShow = o.tidakHadir.length ? ` Tidak hadir: ${namesLine(o.tidakHadir)} (${o.tidakHadir.length}).` : ''
  const batal = o.alumniBatal > 0 ? `, dan ${o.alumniBatal} yang Batal wisuda` : ''
  return `${o.diwisuda} diwisuda.${noShow} ${o.menunggu} menunggu gelombang berikutnya. ${o.alumni + o.alumniBatal} menjadi Alumni: ${o.alumni} yang lulus di gelombang ini, hadir atau tidak${batal}.`
}

/** HADIR_NOT_ALLOWED carries `details.ids`: the ticked students who cannot be Hadir. Returns the ticks without them, and who was refused. A missing or odd `details` refuses nobody. */
export function withoutRefused(ticked: Set<string>, details: unknown): { ticked: Set<string>; refused: string[] } {
  const ids = (details as { ids?: unknown } | null | undefined)?.ids
  const refused = Array.isArray(ids) ? ids.filter((i): i is string => typeof i === 'string') : []
  return { ticked: new Set([...ticked].filter((id) => !refused.includes(id))), refused }
}
