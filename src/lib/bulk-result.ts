export type SkippedStudent = { nim: string; name: string; why: string }

export type BulkSummary =
  | { kind: 'toast'; changed: number }
  | { kind: 'dialog'; changed: number; skipped: SkippedStudent[] }

// Accepts MagangBulkResult and BulkStatusResult (reason optional).
export function summarizeBulk(
  result: { changed: number; skipped: { nim: string; name: string; reason?: string }[] },
  why: Record<string, string>,
): BulkSummary {
  if (result.skipped.length === 0) return { kind: 'toast', changed: result.changed }
  return {
    kind: 'dialog',
    changed: result.changed,
    skipped: result.skipped.map((s) => ({
      nim: s.nim,
      name: s.name,
      why: (s.reason && why[s.reason]) || 'tidak bisa diubah',
    })),
  }
}
