import { LEVEL_LABELS, type Level } from './labels'

export type Component = 'kehadiran' | 'tugas' | 'sikap' | 'praktik' | 'ujian'
export type Weights = Record<Component, number>

const ORDER: Component[] = ['kehadiran', 'tugas', 'sikap', 'praktik', 'ujian']

export const COMPONENT_LABELS: Record<Component, string> = { kehadiran: 'Kehadiran', tugas: 'Tugas', sikap: 'Sikap', praktik: 'Praktik', ujian: 'Ujian' }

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

/** A saved score as it is shown in a box. */
export const scoreText = (n: number | null) => (n === null ? '' : String(n).replace('.', ','))

type SheetRow = { enrollmentId: string; scores: Record<Component, number | null> }
export type TypedScores = Record<string, Partial<Record<Component, string>>>

/** The PUT rows from the saved rows and the typed text: unchanged cells drop out, weight-0 components are never sent, a bad entry counts as invalid. */
export function changedRows(rows: SheetRow[], typed: TypedScores, weights: Weights) {
  const out: { enrollmentId: string; scores: Partial<Record<Component, number | null>> }[] = []
  let invalid = 0
  for (const r of rows) {
    const scores: Partial<Record<Component, number | null>> = {}
    for (const c of visibleComponents(weights)) {
      const text = typed[r.enrollmentId]?.[c]
      if (text === undefined) continue
      const parsed = parseScoreInput(text)
      if (parsed === 'invalid') invalid++
      else if (parsed !== r.scores[c]) scores[c] = parsed
    }
    if (Object.keys(scores).length) out.push({ enrollmentId: r.enrollmentId, scores })
  }
  return { rows: out, invalid }
}

/** The mark of each row not counted while another row of the same course counts: "diulang" when that one is in the same or a later semester (two programs' rows of one term come in either order), "sudah lulus sebelumnya" when it is earlier. */
export function repeatedIds(terms: { courses: { enrollmentId: string; code: string; counts: boolean }[] }[]): Map<string, string> {
  const rows = terms.flatMap((t, i) => t.courses.map((c) => ({ ...c, i })))
  const marks = new Map<string, string>()
  for (const r of rows) {
    const counted = r.counts ? undefined : rows.find((l) => l.counts && l.code === r.code)
    // Counted in this or a later semester: this attempt was redone. Counted earlier: a newer row with no nilai doesn't replace a pass (API latestCourseNilai)
    if (counted) marks.set(r.enrollmentId, counted.i >= r.i ? 'diulang' : 'sudah lulus sebelumnya')
  }
  return marks
}
