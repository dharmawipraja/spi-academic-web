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
