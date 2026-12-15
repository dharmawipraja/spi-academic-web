import type { components } from '@/lib/api/schema'

export type Skip = components['schemas']['Skip']

/** A skipped student as one line, "NIM · Nama: message" in the API's own words; a skip with no NIM and name (the record is gone) is only the message. */
export const skipLine = (s: Skip): string => (s.nim || s.name ? `${s.nim} · ${s.name}: ${s.message}` : s.message)

/** "8 berhasil · 2 dilewati" and one skipLine per skip. */
export function summarizeBulk(r: { changed: number; skipped: Skip[] }): { title: string; lines: string[] } {
  return {
    title: r.skipped.length ? `${r.changed} berhasil · ${r.skipped.length} dilewati` : `${r.changed} berhasil`,
    lines: r.skipped.map(skipLine),
  }
}

/** After a bulk action the selection is exactly the skipped ones, so the next try reaches them. */
export const selectionAfter = (r: { skipped: Skip[] }): string[] => r.skipped.map((s) => s.id)

// An action's name (the result dialog's heading) and what its toast says it did; `who` is a name or "3 mahasiswa"
export type ActionWords = { title: string; done: (who: string) => string }
type Outcome = { done?: string; refused?: string; result?: { heading: string; summary: ReturnType<typeof summarizeBulk> }; nothing?: true }

/**
 * What a student action's answer shows. One student (`name`): a toast that names them, or the refusal in the API's own
 * words (the owner, 2026-11-19). Several: a toast with the count and, when some were skipped, the result dialog (spec §8).
 * `note` (when kasir was read) goes with each.
 */
export function outcomeOf(r: { changed: number; skipped: Skip[] }, words: ActionWords, o: { name?: string; note?: string } = {}): Outcome {
  const tail = o.note ? ` · ${o.note}` : ''
  const done = r.changed ? `${words.done(o.name ?? `${r.changed} mahasiswa`)}${tail}` : undefined
  if (o.name !== undefined) return r.skipped[0] ? { refused: `${r.skipped[0].message}${tail}` } : done ? { done } : { nothing: true }
  if (!done && !r.skipped.length) return { nothing: true }
  const summary = summarizeBulk(r)
  return { ...(done && { done }), ...(r.skipped.length > 0 && { result: { heading: words.title, summary: { ...summary, title: `${summary.title}${tail}` } } }) }
}
