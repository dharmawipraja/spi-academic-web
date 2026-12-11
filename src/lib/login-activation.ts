import type { components } from '@/lib/api/schema'
import { selectionAfter, summarizeBulk } from '@/lib/bulk-result'

type Result = components['schemas']['LoginActivationResult']

/** Aktifkan akun login's result: the failed emails first, then the skips; those students become the selection */
export function activationSummary(r: Result) {
  const skipped = [...r.failed, ...r.skipped]
  return { summary: summarizeBulk({ changed: r.sent, skipped }), pick: selectionAfter({ skipped }) }
}
