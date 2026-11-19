import { useState } from 'react'
import { toast } from 'sonner'
import { BulkResultDialog } from '@/components/bulk-result-dialog'
import { type ActionWords, outcomeOf, type Skip, selectionAfter, summarizeBulk } from '@/lib/bulk-result'
import { undoToast } from '@/lib/undo-toast'

type Report = {
  // One student, by name: a toast naming them, or their refusal. Without it, several (the count and the result dialog).
  name?: string
  // When kasir was read, for Luluskan
  note?: string
  // Puts Urungkan on the success toast; it reaches exactly the students changed, so it is there when some were skipped too
  undo?: () => Promise<void>
  // Run from the ticked rows: the ticks become exactly the skipped ones, none when nobody was (spec §8)
  fromTicks?: boolean
}

/**
 * Shows what a student action did, the same way for magang and wisuda (`outcomeOf`). `pick` sets the page's ticks; the
 * result dialog's "Pilih yang dilewati" uses it too. The caller renders `dialog`.
 */
export function useActionOutcome(pick?: (ids: string[]) => void) {
  const [shown, setShown] = useState<{ heading: string; summary: ReturnType<typeof summarizeBulk>; ids: string[] } | null>(null)
  const report = (r: { changed: number; skipped: Skip[] }, words: ActionWords, o: Report = {}) => {
    const out = outcomeOf(r, words, o)
    if (out.done) {
      if (o.undo) undoToast(out.done, o.undo)
      else toast.success(out.done)
    }
    if (out.refused) toast.error(out.refused)
    if (out.nothing) toast.info('Tidak ada yang berubah')
    if (o.fromTicks) pick?.(selectionAfter(r))
    if (out.result) setShown({ ...out.result, ids: selectionAfter(r) })
  }
  return {
    report,
    dialog: shown && <BulkResultDialog heading={shown.heading} summary={shown.summary} onClose={() => setShown(null)} onPickSkipped={pick && (() => pick(shown.ids))} />,
  }
}
