import { type GraderRole, LEVEL_LABELS, type Level } from './labels'

export type Component = 'kehadiran' | 'tugas' | 'sikap' | 'praktik' | 'ujian'
export type Weights = Record<Component, number>

// The order staff enter nilai in (SPI, 2026-12-24), as the API's COMPONENTS and its Excel files
const ORDER: Component[] = ['kehadiran', 'tugas', 'sikap', 'ujian', 'praktik']

export const COMPONENT_LABELS: Record<Component, string> = { kehadiran: 'Kehadiran', tugas: 'Tugas', sikap: 'Sikap', ujian: 'UAS', praktik: 'Praktik' }

/** Components with a weight above 0, in the fixed order; a weight-0 component is hidden and not needed. */
export function visibleComponents(weights: Weights): Component[] {
  return ORDER.filter((c) => weights[c] > 0)
}

/** What was typed in a score box: empty is null (not entered), 0 to 100 with at most 2 decimals, comma or point. */
export function parseScoreInput(text: string): number | null | 'invalid' {
  const t = text.trim().replace(',', '.')
  if (t === '') return null
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return 'invalid'
  const n = Number(t)
  return n > 100 ? 'invalid' : n
}

export const progressText = (complete: number, total: number) => `nilai ${complete}/${total} lengkap`

export const finalText = (final: number | null) => (final === null ? 'belum lengkap' : String(final).replace('.', ','))

/**
 * The mark beside a student on a class's lists, or null. An earlier program's row that counts for the later program after a
 * mid-semester Lanjut program (continuedAs) is left (marked status) in the data, yet the student still sits in the class.
 */
export function rowMark(r: { left: boolean; continuedAs: Level | null }, leftText: string): { left: boolean; text: string } | null {
  if (r.continuedAs) return { left: false, text: `lanjut ke ${LEVEL_LABELS[r.continuedAs]}` }
  return r.left ? { left: true, text: leftText } : null
}

/**
 * The status shown beside a student on a class's list. A continued seat (continuedAs) is the later program, In house. On an
 * earlier program's row the student left, the later program's status when it says why (Cuti, Keluar, Magang, Lulus); after a
 * Lanjut into another kelas the later program is In house elsewhere, so the row keeps its own Naik program.
 */
export function rowStatus<S extends string>(r: { status: S; left: boolean; continuedAs: Level | null; laterStatus: S | null }): S | 'in_house' {
  if (r.continuedAs) return 'in_house'
  return r.left && r.laterStatus && r.laterStatus !== 'in_house' ? r.laterStatus : r.status
}

/** Luluskan counted this row (its own entry or a later one is Lulus): the API refuses Keluarkan and Batalkan on it (NILAI_TERKUNCI). */
export const lulusRow = (r: { status: string; laterStatus: string | null }) => r.status === 'lulus' || r.laterStatus === 'lulus'

/** A saved score as it is shown in a box. */
export const scoreText = (n: number | null) => (n === null ? '' : String(n).replace('.', ','))

type SheetRow = { enrollmentId: string; scores: Record<Component, number | null> }
/** A typed cell: its text, and the saved value it had when typing began (a refetch may change the saved one since) */
export type TypedCell = { text: string; base: number | null }
export type TypedScores = Record<string, Partial<Record<Component, TypedCell>>>

/** A keystroke in a score box: the text, and the base the box's first keystroke kept (the value saved then), sent as `before` */
export function typeInto<K extends string>(typed: Partial<Record<K, TypedCell>>, c: K, text: string, saved: number | null): Partial<Record<K, TypedCell>> {
  // Not ??: a base of null (empty when typing began) is a real base
  const prev: TypedCell | undefined = typed[c]
  return { ...typed, [c]: { text, base: prev ? prev.base : saved } }
}

/**
 * What one nilai sheet box shows: the saved value, or the typed text. A box typed back to the value it started from is no
 * change, so when a newer value was saved since (an import, another save) the saved one shows (SAK-50); while nothing was
 * saved since, the text stays as typed. `changed` is a cell changedRows sends.
 */
export function boxState(saved: number | null, cell: TypedCell | undefined) {
  if (cell === undefined) return { value: scoreText(saved), changed: false, bad: false }
  const parsed = parseScoreInput(cell.text)
  if (parsed === cell.base && saved !== cell.base) return { value: scoreText(saved), changed: false, bad: false }
  return { value: cell.text, changed: parsed !== 'invalid' && parsed !== cell.base && parsed !== saved, bad: parsed === 'invalid' }
}

/**
 * The PUT rows from the saved rows and the typed cells: a cell left at the value it started from, or typed to the value saved
 * now, drops out; weight-0 components are never sent; a bad entry counts as invalid. `before` is each changed cell's value
 * when typing began, so a value someone else saved meanwhile is refused (NILAI_BERUBAH) instead of overwritten, even after a
 * refetch brought it into the sheet.
 */
export function changedRows(rows: SheetRow[], typed: TypedScores, weights: Weights) {
  type Cells = Partial<Record<Component, number | null>>
  const out: { enrollmentId: string; scores: Cells; before: Cells }[] = []
  let invalid = 0
  for (const r of rows) {
    const scores: Cells = {}
    const before: Cells = {}
    for (const c of visibleComponents(weights)) {
      const cell = typed[r.enrollmentId]?.[c]
      if (cell === undefined) continue
      const parsed = parseScoreInput(cell.text)
      if (parsed === 'invalid') invalid++
      else if (parsed !== cell.base && parsed !== r.scores[c]) {
        scores[c] = parsed
        before[c] = cell.base
      }
    }
    if (Object.keys(scores).length) out.push({ enrollmentId: r.enrollmentId, scores, before })
  }
  return { rows: out, invalid }
}

// SPI's exam forms, as the API's exam-sql.ts: the pembimbing grades 3 aspects, each of the two penguji 5 (Laporan: first 3, Seminar: last 2)
export const PEMBIMBING_ASPECTS = ['format', 'bimbingan', 'ketepatan'] as const
export const PENGUJI_ASPECTS = ['pendahuluan', 'teori', 'pembahasan', 'presentasi', 'materi'] as const
export type Aspect = (typeof PEMBIMBING_ASPECTS)[number] | (typeof PENGUJI_ASPECTS)[number]
export const ASPECT_LABELS: Record<Aspect, string> = {
  format: 'Kesesuaian format', bimbingan: 'Keaktifan bimbingan', ketepatan: 'Ketepatan waktu',
  pendahuluan: 'Pendahuluan', teori: 'Konsep dan landasan teori', pembahasan: 'Pembahasan, kesimpulan & saran', presentasi: 'Cara presentasi', materi: 'Penguasaan materi',
}
/** SPI's indicator for each pembimbing aspect, verbatim from the form; the penguji aspects have none */
export const PEMBIMBING_INDICATORS: Partial<Record<Aspect, string>> = {
  format: 'Kelengkapan bagian laporan, sistematika, format pengetikan, tabel/gambar, kutipan dan daftar pustaka sesuai pedoman SPI.',
  bimbingan: 'Kehadiran dan kesiapan saat bimbingan, komunikasi, tindak lanjut masukan, serta konsistensi menunjukkan perkembangan laporan.',
  ketepatan: 'Kepatuhan terhadap jadwal/tenggat, ketepatan pengumpulan draf, penyelesaian revisi, dan penyerahan laporan akhir.',
}
/** The aspects a role grades; both penguji grade the same five */
export const aspectsOf = (role: GraderRole): readonly Aspect[] => (role === 'pembimbing' ? PEMBIMBING_ASPECTS : PENGUJI_ASPECTS)

// The weights of an ujian laporan or tugas akhir with nothing saved yet, as the API's EXAM_WEIGHTS
export const EXAM_WEIGHTS = {
  pembimbing: { format: 40, bimbingan: 30, ketepatan: 30 },
  penguji: { pendahuluan: 20, teori: 20, pembahasan: 20, presentasi: 20, materi: 20 },
}

/**
 * The PATCH /api/magang/nilai part of one grader row's Simpan: a new dosen without the typed boxes (the API clears the last
 * dosen's parts, the new one fills them), with the role's aspects as shown as `before`, so parts the last dosen saved since
 * are not cleared unseen (SAK-35); or null alone to remove the dosen (Kosongkan), else only the role's aspects that changed; null when
 * nothing changed, 'invalid' for a bad box. `dosen` undefined: not changed here. `before` is each changed aspect when typing
 * began (as changedRows), so a save someone made since is refused (NILAI_BERUBAH).
 */
export function graderChange(g: { role: GraderRole; dosen: { id: string } | null; scores: Partial<Record<Aspect, number | null>> }, dosen: string | null | undefined, typed: Partial<Record<Aspect, TypedCell>>) {
  if (dosen !== undefined && dosen !== (g.dosen?.id ?? null))
    return dosen === null ? { dosenId: null } : { dosenId: dosen, before: Object.fromEntries(aspectsOf(g.role).map((a) => [a, g.scores[a] ?? null])) as Partial<Record<Aspect, number | null>> }
  const scores: Partial<Record<Aspect, number | null>> = {}
  const before: Partial<Record<Aspect, number | null>> = {}
  for (const a of aspectsOf(g.role)) {
    const cell = typed[a]
    if (cell === undefined) continue
    const parsed = parseScoreInput(cell.text)
    if (parsed === 'invalid') return 'invalid' as const
    if (parsed !== cell.base && parsed !== (g.scores[a] ?? null)) {
      scores[a] = parsed
      before[a] = cell.base
    }
  }
  return Object.keys(scores).length ? { scores, before } : null
}

/**
 * The mark of each row not counted while another row of the same course counts, by position in the API's list (term, course,
 * then when the row was made): "diulang" when the counted row comes after it; when it comes before (a newer row with no
 * nilai doesn't replace a pass, API latestCourseNilai), "sudah lulus sebelumnya" only if that counted row passed, else
 * "nilai sebelumnya dihitung" (a pass, then a retake given a 0 or not finished, then an empty row: the retake counts).
 */
export function repeatedIds(terms: { courses: { enrollmentId: string; code: string; counts: boolean; final: number | null }[] }[]): Map<string, string> {
  const rows = terms.flatMap((t) => t.courses)
  // The API counts one row per course; `listed` holds the courses whose counted row came already
  const counted = new Map(rows.filter((r) => r.counts).map((r) => [r.code, r.final]))
  const listed = new Set<string>()
  const marks = new Map<string, string>()
  for (const r of rows) {
    if (r.counts) listed.add(r.code)
    else marks.set(r.enrollmentId, !listed.has(r.code) ? 'diulang' : (counted.get(r.code) ?? 0) > 0 ? 'sudah lulus sebelumnya' : 'nilai sebelumnya dihitung')
  }
  return marks
}

/** A student's own final (Nilai saya, SAK-6): belum lengkap until complete; a 0 is not passed, said in words (Lulus = above 0) */
export function studentFinal(final: number | null): { text: string; failed: boolean } {
  if (final === 0) return { text: '0 · tidak lulus', failed: true }
  return { text: finalText(final), failed: false }
}
