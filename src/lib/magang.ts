import type { components } from '@/lib/api/schema'
import { formatJamWita, formatTanggal, pastDayError, todayWita } from '@/lib/format'
import { type Level, MAGANG_LIST_LABELS, MAGANG_STATES, hasTugasAkhir, isAway } from '@/lib/labels'

export type MagangTarget = components['schemas']['MagangStartBody']['target']
export type StudentHistory = components['schemas']['StudentHistory']
export type MagangBulkResult = components['schemas']['MagangBulkResult']
// Luluskan's answer also says when the kasir data was read
export type LuluskanResult = components['schemas']['LuluskanResult']

// The Magang page's lists, in tab order; no `list` in the URL means Sedang magang
export const MAGANG_LISTS = MAGANG_STATES.map((key) => ({ key, label: MAGANG_LIST_LABELS[key] }))
export type MagangList = (typeof MAGANG_STATES)[number]

// A YYYY-MM-DD day's year, month and day; a missing part is NaN, as Number(undefined) is
const parts = (day: string): [number, number, number] => {
  const [y = NaN, m = NaN, d = NaN] = day.split('-').map(Number)
  return [y, m, d]
}

/** How long since a WITA day: "< 1 mgg", "3 mgg", then whole calendar months ("8 bln"); a dash when unknown. */
export function lamaText(startedOn: string | null, today: string = todayWita()): string {
  if (!startedOn) return '–'
  const [sy, sm, sd] = parts(startedOn)
  const [ty, tm, td] = parts(today)
  const months = (ty - sy) * 12 + (tm - sm) - (td < sd ? 1 : 0)
  if (months >= 1) return `${months} bln`
  const days = (Date.UTC(ty, tm - 1, td) - Date.UTC(sy, sm - 1, sd)) / 86_400_000
  return days < 7 ? '< 1 mgg' : `${Math.floor(days / 7)} mgg`
}

/** A Mulai, Kembali or Pindah date: filled, from 2000 on (and from `min` when given), and not after today WITA, as the API checks. */
export function dateError(date: string, today = todayWita(), min?: string): string | undefined {
  if (!date) return 'Isi tanggalnya.'
  const past = pastDayError(date, 'Tanggal', today)
  if (past) return `${past}.`
  if (min && date < min) return `Tanggal paling awal ${formatTanggal(min)}.`
}

/**
 * What Perbaiki riwayat status sends for one period: only what changed, so the other field stays as a colleague may have left
 * it since the dialog opened (SAK-80). The day is checked only when it changed, as an imported period may have none.
 */
export function periodFix(p: Pick<StudentHistory['periods'][number], 'status' | 'startedOn' | 'reason'>, startedOn: string, reason: string): { body: { startedOn?: string; reason?: string }; ok: boolean } {
  const away = isAway(p.status)
  const newDay = startedOn !== (p.startedOn ?? '')
  const body = { ...(newDay && { startedOn }), ...(away && reason.trim() !== (p.reason ?? '') && { reason: reason.trim() }) }
  const bad = (newDay && !!dateError(startedOn)) || (away && !reason.trim())
  return { body, ok: Object.keys(body).length > 0 && !bad }
}

/** The first day Pindah tempat takes: the day after the current place began (Mulai for the first); none when unknown. */
export function moveMinDate(placeSince: string | null): string | undefined {
  if (!placeSince) return undefined
  const [y, m, d] = parts(placeSince)
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

// The pass mark of every nilai: more than 0, as the API (magang/nilai.ts passed)
export const PASS_RULE_TEXT = 'lebih dari 0'
export const nilaiPassed = (score: number | null): boolean => score !== null && score > 0
/** A nilai as staff read it: "82", "54,5"; a dash when not entered */
export const nilaiText = (score: number | null): string => (score === null ? '–' : score.toLocaleString('id-ID', { maximumFractionDigits: 2 }))

// An exam's nilai (the ujian laporan magang; D3's tugas akhir): the average of its three dosen once all three are in (SPI, 2026-12-05)
export type ExamProgress = { average: number | null; done: number }
/** An exam's nilai as staff read it: the average, else how many of the three dosen are in; a tugas akhir with no row yet has none */
export const examNilaiText = (n: ExamProgress | null): string => (n && n.average !== null ? nilaiText(n.average) : `${n?.done ?? 0} dari 3 dosen`)

// What Luluskan asks once the laporan is in, in the order the API checks it (academic-api magang/laporan.ts, luluskanSkip),
// worded for staff and for the student. The texts that list the conditions are built from this, so a change to the rule is
// made here once.
const LULUSKAN_ASKS: { d3Only?: true; staff: string; student: string }[] = [
  { staff: `nilai ujian laporan magangnya (rata-rata ketiga dosen) ${PASS_RULE_TEXT}`, student: 'nilai ujian laporan magang Anda dari ketiga dosen lulus' },
  { d3Only: true, staff: `tugas akhirnya diterima dengan nilai ${PASS_RULE_TEXT}`, student: 'tugas akhir Anda diterima dan nilainya lulus' },
  { staff: 'setiap semester kurikulumnya sudah diikuti', student: 'kuliah di semua semester kurikulum Anda sudah diikuti' },
  { staff: `setiap mata kuliah yang pernah diambilnya punya nilai ${PASS_RULE_TEXT}`, student: 'semua mata kuliah Anda lulus' },
  { staff: 'biaya kuliahnya lunas', student: 'biaya kuliah lunas' },
]
/** The conditions for one student's program, or for several programs at once (no level), where D3's own says it is D3's */
export const luluskanAsks = (reader: 'staff' | 'student', level?: Level): string[] =>
  LULUSKAN_ASKS.filter((a) => !a.d3Only || !level || hasTugasAkhir(level)).map((a) => (a.d3Only && !level ? `untuk D3 juga ${a[reader]}` : a[reader]))
/** The same in short, the laporan included, for the one line under a student's name */
export const LULUSKAN_ASKS_SHORT = 'laporan akhirnya diterima, semua nilainya lulus, semua semester kurikulumnya diikuti, dan biaya kuliahnya lunas'
/** Clauses in a sentence: "a, b, dan c" */
export const joinClauses = (clauses: string[]): string => `${clauses.slice(0, -1).join(', ')}, dan ${clauses.at(-1)}`

/** Where a D3 goes after Urungkan unggah tugas akhir: the API's magangStateSql lists it under Tugas akhir only once its ujian laporan magang passed (SAK-37). */
export const afterUndoTugasAkhir = (name: string, ujianLaporanAverage: number | null): string =>
  nilaiPassed(ujianLaporanAverage)
    ? `${name} kembali ke daftar Tugas akhir.`
    : `${name} tetap di daftar Laporan diterima sampai nilai ujian laporan magangnya lulus, lalu masuk daftar Tugas akhir.`

/** The Mahasiswa list's Magang cell: the place under way, "Laporan diterima" once the laporan is in ("Tugas akhir" while D3 waits for it), "Kembali · place" for a magang that ended Kembali, else null. */
export function magangColumn(status: string, magang: { endedAs: 'kembali' | 'berhenti' | null; state?: string | null }, partnerName?: string | null): string | null {
  if (status === 'training') return partnerName ?? null
  if (magang.state === 'menunggu_lunas') return 'Laporan diterima'
  if (magang.state === 'tugas_akhir') return 'Tugas akhir'
  // A Berhenti magang doesn't count as done
  return magang.endedAs === 'kembali' && partnerName ? `Kembali · ${partnerName}` : null
}

/** A confirm's names: the first five, then how many more. `total` counts ticked students whose names are not known here. */
export function namesLine(names: string[], total = names.length): string {
  const shown = names.slice(0, 5).join(', ')
  return total > Math.min(names.length, 5) ? `${shown} +${total - Math.min(names.length, 5)} lainnya` : shown
}

/** "Data kasir 14.05": the WITA time kasir was last read, or nothing when it never was. */
export function kasirText(syncedAt: string | null | undefined): string {
  if (!syncedAt) return ''
  return `Data kasir ${formatJamWita(syncedAt).replace(':', '.')}`
}

/** The filters kept when the Magang page changes list: Dosen pembimbing means a running magang and "Lebih dari 6 bulan" is about one, so both belong to Sedang magang alone; Nilai is about a student back from magang, so it belongs to the two lists after Kembali. The other lists would match nothing. */
export const NILAI_LISTS: readonly MagangList[] = ['menunggu_laporan', 'menunggu_lunas']
export function searchForList<S extends { supervisor?: unknown; lama6?: unknown; nilai?: unknown }>(s: S, list: MagangList): S {
  const { supervisor, lama6, nilai, ...rest } = s
  return { ...rest, ...(list === 'sedang' ? { supervisor, lama6 } : {}), ...(NILAI_LISTS.includes(list) ? { nilai } : {}) } as S
}

type MagangFields = { partnerId: string | null; startedOn: string; supervisorId: string | null; endedOn: string }
type MagangStep = { to: 'magang'; name: string; body: { supervisorId?: string; endedOn?: string } } | { to: 'place'; name: string; body: { partnerId?: string; startedOn?: string } }

/**
 * What one Simpan of Perbaiki magang sends: the fields that differ from what is saved (`was`; '' is a day not known), of
 * those the form shows. The place and the magang are two routes, and the API keeps the place on or before the end after
 * each one: moved earlier past the day the place still has, the end is refused until the place has moved; else the end
 * goes first and makes room. `name` says what a request held, for when only the first of the two saved.
 */
export function magangFixes(was: MagangFields, now: MagangFields, shows: { supervisor: boolean; end: boolean }): MagangStep[] {
  const supervisorId = shows.supervisor && now.supervisorId !== was.supervisorId ? now.supervisorId : null
  const endedOn = shows.end && now.endedOn !== was.endedOn ? now.endedOn : null
  const partnerId = now.partnerId !== was.partnerId ? now.partnerId : null
  const startedOn = now.startedOn !== was.startedOn ? now.startedOn : null
  const steps: MagangStep[] = []
  // An emptied day is still a change (the form refuses it), so a day is compared with null
  if (supervisorId || endedOn !== null) {
    const name = endedOn === null ? 'Dosen pembimbing' : supervisorId ? 'Tanggal kembali dan dosen pembimbing' : 'Tanggal kembali'
    steps.push({ to: 'magang', name, body: { ...(supervisorId && { supervisorId }), ...(endedOn !== null && { endedOn }) } })
  }
  if (partnerId || startedOn !== null) steps.push({ to: 'place', name: 'Tempat', body: { ...(partnerId && { partnerId }), ...(startedOn !== null && { startedOn }) } })
  return endedOn && was.startedOn && endedOn < was.startedOn ? steps.reverse() : steps
}
