// Digits only, dots allowed as thousands separators; blank means 0. NaN when invalid.
export const parseAmount = (s: string): number => {
  const t = s.trim()
  if (t === '') return 0
  return /^\d+(\.\d{3})*$|^\d+$/.test(t) ? Number(t.replaceAll('.', '')) : Number.NaN
}

// Keeps only the entries whose value differs from the original, so a stale save can't overwrite a colleague's change.
export function changedFields<T extends Record<string, unknown>>(original: T, next: T): Partial<T> {
  const out: Partial<T> = {}
  for (const k of Object.keys(next) as (keyof T)[]) if (next[k] !== original[k]) out[k] = next[k]
  return out
}
