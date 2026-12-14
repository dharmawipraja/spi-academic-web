import type { components } from '@/lib/api/schema'
import { formatRupiah, formatTanggal } from '@/lib/format'
import { type Level, WISUDA_WORDS, hasTugasAkhir } from '@/lib/labels'
import type { ActionWords } from '@/lib/bulk-result'
import { namesLine } from '@/lib/magang'
import { WISUDA_ACTION_LABELS, type WisudaAction, wisudaActions } from '@/lib/entry-actions'

export type Candidate = components['schemas']['GraduationCandidate']
export type Round = components['schemas']['RoundSummary']
export type AttendanceRow = components['schemas']['AttendanceRow']
export type AttendanceSheet = components['schemas']['AttendanceSheet']
export type MyGraduation = NonNullable<components['schemas']['MyGraduation']>

// en-CA formats as YYYY-MM-DD, so the WITA calendar date compares as text against the API's date
const witaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' })

/** Past Pendaftaran tutup, a WITA calendar date: the same rule as the API's */
export const isPastDeadline = (registrationClosesOn: string, now = new Date()): boolean => witaDay.format(now) > registrationClosesOn


/**
 * What the gelombang form warns before saving a new Pendaftaran tutup, or null: the API takes into an open gelombang the
 * waiting students whose laporan came in by the new day, also a day that has passed (spec §6.3). Every one of them has a
 * laporan after the old day, so a day moved earlier takes nobody. A day not yet passed takes them all (SAK-45).
 */
export function joiningWarning(round: { closedAt: string | null; registrationClosesOn: string }, deadline: string, waiting: number, now = new Date()): string | null {
  if (round.closedAt || waiting === 0 || !deadline || deadline <= round.registrationClosesOn) return null
  return isPastDeadline(deadline, now)
    ? 'Mahasiswa yang menunggu gelombang wisuda berikutnya dan laporannya masuk sampai tanggal ini akan masuk gelombang ini saat disimpan.'
    : `${waiting} mahasiswa yang menunggu gelombang wisuda berikutnya akan masuk gelombang ini saat disimpan.`
}
// A datetime-local input holds WITA wall time (YYYY-MM-DDTHH:mm); the API stores an instant
const witaParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const toWitaInput = (iso: string | null): string => {
  if (!iso) return ''
  const p = Object.fromEntries(witaParts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}
export const fromWitaInput = (v: string): string | null => (v ? `${v}:00+08:00` : null)

/** One rule decides which wisuda actions fit a student, for the panel, the bulk bar and the student page: `wisudaActions` (spec §6.3). */
export const actionFits = (action: WisudaAction, c: Pick<Candidate, 'word' | 'feePaidAt'>): boolean => wisudaActions({ word: c.word, feePaid: !!c.feePaidAt }).includes(action)

// What a wisuda action says it did, for the toast that carries its Urungkan; `who` is a name or "3 mahasiswa"
const DONE: Record<WisudaAction, (who: string) => string> = {
  tandai_bayar: (w) => `Biaya wisuda ${w} ditandai sudah dibayar`,
  hapus_tanda_bayar: (w) => `Tanda bayar wisuda ${w} dihapus`,
  tidak_ikut: (w) => `${w} tidak ikut gelombang ini`,
  ikutkan_gelombang: (w) => `${w} ikut gelombang ini lagi`,
  batal: (w) => `Wisuda ${w} dibatalkan`,
  ikutkan_wisuda: (w) => `${w} diikutkan wisuda lagi`,
}
export const wisudaWords = (action: WisudaAction): ActionWords => ({ title: WISUDA_ACTION_LABELS[action], done: DONE[action] })

// Tidak ikut and Batal wisuda are saved with a reason; the confirm says what the others do
const REASON_TEXT: Partial<Record<WisudaAction, (who: string) => string>> = {
  tidak_ikut: (w) => `${w} tidak ikut gelombang ini dan menunggu gelombang wisuda berikutnya. Alasannya tersimpan di catatan.`,
  batal: (w) => `${w} tidak akan ikut wisuda. Bila hanya salah dicatat Lulus, pakai Urungkan lulus di halaman mahasiswanya, lalu Urungkan unggah laporan bila laporannya juga salah.`,
}
const EFFECT: Partial<Record<WisudaAction, string>> = {
  tandai_bayar: 'Biaya wisuda ditandai sudah dibayar. Bila biaya kuliahnya belum lunas, statusnya menjadi Biaya kuliah belum lunas.',
  hapus_tanda_bayar: 'Tanda bayar biaya wisuda dihapus.',
  ikutkan_gelombang: 'Mereka ikut gelombang ini lagi.',
  ikutkan_wisuda: 'Mereka masuk gelombang seperti Lulus yang baru.',
}

/** The request for a wisuda action on these wisuda records: the reason goes only with Tidak ikut and Batal wisuda. */
export const wisudaBody = (action: WisudaAction, ids: string[], reason?: string): components['schemas']['CandidateAction'] =>
  action === 'tidak_ikut' || action === 'batal' ? { action, ids, reason: reason ?? '' } : { action, ids }

/**
 * What a wisuda action asks before it runs, wherever it is started: a reason for Tidak ikut and Batal wisuda; a confirm
 * naming the students for several, or when `dropped` ticked students did not fit; else nothing ('run').
 */
export function wisudaAsk(action: WisudaAction, names: string[], dropped = 0): { step: 'reason' | 'confirm' | 'run'; title: string; description: string; confirmLabel: string } {
  const title = WISUDA_ACTION_LABELS[action]
  const one = names.length === 1
  const notFit = dropped ? ` ${dropped} tidak cocok untuk tindakan ini.` : ''
  const confirmLabel = one ? title : `${title} untuk ${names.length} mahasiswa`
  const reason = REASON_TEXT[action]
  if (reason) return { step: 'reason', title, description: reason(one ? names[0] : `${names.length} mahasiswa (${namesLine(names)})`) + notFit, confirmLabel }
  return { step: one && !dropped ? 'run' : 'confirm', title, description: `${names.length} mahasiswa: ${namesLine(names)}. ${EFFECT[action] ?? ''}${notFit}`, confirmLabel }
}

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
      return { text: `Ditutup${r.closedAt ? ` ${dayMonth(r.closedAt)}` : ''}: ${counts.sudah_diwisuda} diwisuda, ${counts.tidak_hadir + counts.tidak_ikut} menunggu gelombang wisuda berikutnya.` }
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
      return 'Belum ada gelombang wisuda'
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

/** The one line saying what the upload will do, read from the API's preview. The upload never makes Lulus (the owner, 2026-11-28); D3 also needs its tugas akhir (SPI, 2026-12-01). */
export const laporanPreviewLine = (name: string, p: Pick<LaporanPreview, 'outcome'>, level?: Level): string =>
  p.outcome === 'ganti_file'
    ? `Laporan diganti. Status ${name} dan nilainya tidak berubah.`
    : `Laporan diterima. ${name} lulus lewat Luluskan, setelah nilai ujian laporan magangnya dari ketiga dosen lengkap${level && hasTugasAkhir(level) ? ', tugas akhirnya diterima dan dinilai, dan' : ' dan'} biaya kuliahnya lunas.`

export const laporanButton = (outcome: LaporanOutcome): string => (outcome === 'ganti_file' ? 'Ganti laporan' : 'Unggah laporan')

/** Which field an upload refusal is about, so its message sits next to it. */
export const laporanErrorField = (code: string): 'student' | 'file' | 'returnedOn' | 'general' =>
  code === 'BEFORE_MAGANG_START' || code === 'TANGGAL_KEMBALI_BUKAN_TRAINING'
    ? 'returnedOn'
    : code === 'FILE_TOO_LARGE' || code === 'FILE_TYPE_NOT_ALLOWED'
      ? 'file'
      : ['MAGANG_REQUIRED', 'NOT_STUDYING', 'STUDENT_NOT_FOUND', 'MAGANG_BELUM_LULUS', 'TUGAS_AKHIR_TIDAK_ADA'].includes(code)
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

/** The reason the API writes when closing turns a biaya wisuda belum bayar student into Tidak ikut; the Koreksi dialog names what that one needs. Which rows Koreksi takes is the API's `correctable`. */
export const BELUM_BAYAR_REASON = 'belum bayar biaya wisuda'

/** The live numbers of the attendance page: Terdaftar rows are Hadir when ticked and Tidak hadir when not; every row that cannot attend is Tidak ikut. */
export function attendanceCounts(rows: AttendanceRow[], ticked: Set<string>): { hadir: number; tidakHadir: number; tidakIkut: number } {
  const n = { hadir: 0, tidakHadir: 0, tidakIkut: 0 }
  for (const r of rows) {
    if (!r.canAttend) n.tidakIkut++
    else if (ticked.has(r.id)) n.hadir++
    else n.tidakHadir++
  }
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
  return `${o.diwisuda} diwisuda.${noShow} ${o.menunggu} menunggu gelombang wisuda berikutnya. ${o.alumni + o.alumniBatal} menjadi Alumni: ${o.alumni} yang lulus di gelombang ini, hadir atau tidak${batal}.`
}

/** HADIR_NOT_ALLOWED carries `details.ids`: the ticked students who cannot be Hadir. Returns the ticks without them, and who was refused. A missing or odd `details` refuses nobody. */
export function withoutRefused(ticked: Set<string>, details: unknown): { ticked: Set<string>; refused: string[] } {
  const ids = (details as { ids?: unknown } | null | undefined)?.ids
  const refused = Array.isArray(ids) ? ids.filter((i): i is string => typeof i === 'string') : []
  return { ticked: new Set([...ticked].filter((id) => !refused.includes(id))), refused }
}

/**
 * What Catat kehadiran dan tutup sends: the ticked students who can be Hadir, and every student the page shows as
 * Terdaftar, so the API refuses a page that is out of date (KEHADIRAN_BERUBAH, SAK-43).
 */
export function closeBody(rows: { id: string; canAttend: boolean }[], ticked: Set<string>): { hadir: string[]; terdaftar: string[] } {
  const tickable = rows.filter((r) => r.canAttend)
  return { hadir: tickable.filter((r) => ticked.has(r.id)).map((r) => r.id), terdaftar: tickable.map((r) => r.id) }
}

/** "Sabtu, 24 Apr 2027 · 09.00 WITA · Nusa Dua", or that the day is still to come (spec §6.7). */
export function ceremonyLine(r: { ceremonyAt: string | null; location: string | null }): string {
  if (!r.ceremonyAt) return 'Tanggal upacara diumumkan menyusul'
  const p = parts(r.ceremonyAt, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
  return `${p.weekday}, ${p.day} ${p.month} ${p.year} · ${clock(r.ceremonyAt)} WITA${r.location ? ` · ${r.location}` : ''}`
}

const shortDay = (d: string) => dayMonth(`${d}T00:00:00+08:00`)

/** The student portal's Wisuda card in words (spec §6.7): a headline, the steps still to do or done, and one sentence for the states without steps. */
export function portalLines(g: MyGraduation): { headline: string | null; steps: { mark: 'done' | 'todo'; text: string; detail?: string }[]; sentence: string | null } {
  const none = { headline: null, steps: [], sentence: null }
  const paid = g.feePaidOn ? ' Biaya wisuda sudah dibayar.' : ''
  const next = 'Anda otomatis ikut gelombang wisuda berikutnya.'
  const reason = g.reason ? ` (${g.reason})` : ''
  const lastRound = g.lastRoundName ?? g.round?.name ?? 'gelombang sebelumnya'
  if (g.word === null) {
    // Luluskan refuses a Cuti student, so waiting for lunas would not help
    if (g.status === 'cuti') return { ...none, sentence: 'Laporan Anda sudah diterima. Anda sedang Cuti; hubungi Bagian Akademik untuk melanjutkan.' }
    // Every Luluskan condition, a D3's nilai tugas akhir too: a failed mata kuliah is not waiting for lunas (SAK-87)
    const nilai = g.level === 'd3' ? 'nilai ujian laporan magang Anda dari ketiga dosen dan nilai tugas akhir Anda lengkap' : 'nilai ujian laporan magang Anda dari ketiga dosen lengkap'
    return { ...none, sentence: `Laporan Anda sudah diterima. Anda Lulus setelah semua mata kuliah Anda lulus, ${nilai}, biaya kuliah lunas${g.sisa ? ` (sisa ${formatRupiah(g.sisa)})` : ''}, dan Bagian Akademik meluluskan Anda.` }
  }
  if (g.word === 'batal') return { ...none, sentence: 'Anda tidak terdaftar untuk wisuda. Hubungi Bagian Akademik bila ini keliru.' }
  const headline = `Selamat, Anda sudah Lulus${g.lulusOn ? ` (${formatTanggal(g.lulusOn)})` : ''}.`
  const laporan = { mark: 'done' as const, text: `Laporan akhir diterima${g.laporanReceivedOn ? ` · ${shortDay(g.laporanReceivedOn)}` : ''}` }
  const feeDone = { mark: 'done' as const, text: `Biaya wisuda dibayar${g.feePaidOn ? ` · ${shortDay(g.feePaidOn)}` : ''}` }
  const kuliahTodo = { mark: 'todo' as const, text: `Biaya kuliah belum lunas${g.sisa ? ` · sisa ${formatRupiah(g.sisa)}` : ''}` }
  switch (g.word) {
    case 'belum_bayar':
      return {
        headline,
        steps: [
          laporan,
          // Done only when lunas, as on the staff screens (SAK-42)
          g.lunas ? { mark: 'done', text: 'Biaya kuliah lunas' } : kuliahTodo,
          { mark: 'todo', text: `Bayar biaya wisuda${g.round ? ` sebelum ${shortDay(g.round.registrationClosesOn)}` : ''}`, ...(g.round?.paymentInstructions && { detail: g.round.paymentInstructions }) },
          { mark: 'todo', text: `Terdaftar setelah pembayaran Anda dicatat Bagian Akademik${g.lunas ? '' : ' dan biaya kuliah lunas'}` },
        ],
        sentence: null,
      }
    case 'belum_lunas':
      return {
        headline,
        steps: [laporan, kuliahTodo, feeDone, { mark: 'todo', text: 'Terdaftar setelah biaya kuliah lunas' }],
        sentence: null,
      }
    case 'terdaftar':
      return { headline, steps: [laporan, { mark: 'done', text: 'Biaya kuliah lunas' }, feeDone, { mark: 'done', text: 'Terdaftar' }], sentence: null }
    case 'tidak_ikut':
      return { headline, steps: [], sentence: `Anda tidak ikut ${g.round?.name ?? lastRound}${reason}. ${next}` }
    case 'menunggu': {
      const why: Record<string, string> = {
        lulus_setelah_tutup: `Pendaftaran gelombang sebelumnya sudah tutup ketika Anda Lulus. ${next}`,
        tidak_ikut: `Anda tidak ikut ${lastRound}${reason}. ${next}`,
        tidak_hadir: `Anda tidak hadir di ${lastRound}. ${next}`,
        belum_ada_gelombang: 'Belum ada gelombang wisuda. Anda otomatis ikut gelombang yang dibuka berikutnya.',
      }
      return { headline, steps: [], sentence: (why[g.waitingBecause ?? ''] ?? next) + paid }
    }
    case 'sudah_diwisuda':
      return { headline, steps: [], sentence: `Anda sudah diwisuda di ${g.round?.name ?? lastRound}.` }
  }
}

/**
 * What the gelombang wisuda ask of staff now, for the Beranda: a ceremony that has passed needs its kehadiran recorded and
 * the gelombang closed; a registration closing within `soonDays` with students still unpaid needs a reminder.
 */
export type RoundFollowUp = { kind: 'tutup' | 'bayar'; round: Round; text: string }
export function roundFollowUps(rounds: Round[], today: string, soonDays = 14): RoundFollowUp[] {
  const soon = new Date(`${today}T00:00:00Z`)
  soon.setUTCDate(soon.getUTCDate() + soonDays)
  const limit = soon.toISOString().slice(0, 10)
  return rounds.flatMap((r): RoundFollowUp[] => {
    if (r.phase === 'upacara_lewat') return [{ kind: 'tutup' as const, round: r, text: `Upacara ${r.name} sudah lewat: catat kehadiran lalu tutup gelombang wisudanya.` }]
    if (r.phase === 'pendaftaran_dibuka' && r.registrationClosesOn <= limit && r.counts.belum_bayar > 0) {
      return [{ kind: 'bayar' as const, round: r, text: `Pendaftaran ${r.name} tutup ${dayMonth(`${r.registrationClosesOn}T00:00:00+08:00`)}: ${r.counts.belum_bayar} mahasiswa belum bayar biaya wisuda.` }]
    }
    return []
  })
}

/**
 * The dashboard's Luluskan line (SAK-61): `passed` students have the laporan in and every nilai passed, the rows its link
 * opens (Laporan diterima, nilai Lulus; the Magang page has no payment filter); `lunas` of them are also lunas, the ones
 * Luluskan takes. Null while none can be made Lulus yet.
 */
export function luluskanFollowUp(passed: number, lunas: number): string | null {
  if (!lunas) return null
  const what = 'nilai ujian laporan magang, tugas akhir (D3) dan semua mata kuliah lulus'
  // passed below lunas: its count failed or is behind, so only the lunas count is trusted
  return passed <= lunas
    ? `${lunas} mahasiswa siap diluluskan: laporan diterima, ${what}, dan lunas di kasir. Luluskan mereka.`
    : `${passed} mahasiswa laporan diterima dengan ${what}; ${lunas} di antaranya sudah lunas di kasir dan siap diluluskan. Luluskan melewati yang belum lunas.`
}
