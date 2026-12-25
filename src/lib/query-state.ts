type Read = { data: unknown; error: Error | null }

/**
 * The error a page shows in place of its content: only when there is nothing to show. A page once loaded stays when a later
 * reload fails (each window focus reloads), as replacing it would drop what was typed there; the toast says the reload failed.
 */
export const loadError = (...reads: Read[]): Error | null => reads.find((r) => r.data === undefined && r.error)?.error ?? null

/**
 * For a form that must start from what is stored now, not from an older copy: whether a read made since the page opened
 * (`openedAt`, ms) is in. Once it is, the form stays, also when a later reload fails.
 */
export const freshState = (r: { dataUpdatedAt: number; isError: boolean }, openedAt: number): 'ready' | 'failed' | 'loading' =>
  r.dataUpdatedAt > openedAt ? 'ready' : r.isError ? 'failed' : 'loading'
