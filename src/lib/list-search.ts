import { z } from 'zod'

// A list page's search box, filters, sort and page live in the URL, so a refresh, the back button and a shared link keep them.

export type Dir = 'asc' | 'desc'
export type ListSearch = { q?: string; page?: number; sort?: string; dir?: Dir }
// One list filter: its key in the URL and the API, its button label, and how to name each option value
export type Facet<K extends string = string> = { key: K; label: string; name: (value: string) => string }

// The keys of S that hold a filter's ticked values
export type FacetKeys<S> = { [K in keyof S]-?: NonNullable<S[K]> extends readonly string[] ? K : never }[keyof S] & string

// A hand-edited or stale link drops what it can't read instead of breaking the page
export const loose = <T extends z.ZodType>(t: T) => t.optional().catch(undefined)
export const listSearchShape = { q: loose(z.string()), page: loose(z.number().int().min(1)), dir: loose(z.enum(['asc', 'desc'])) }
export const sortParam = <const T extends readonly [string, ...string[]]>(keys: T) => loose(z.enum(keys))
export const facetParam = <T extends z.ZodType>(item: T) => loose(z.array(item))

/** The pager's line: which rows are shown, and of what. */
export function showing(page: number, pageSize: number, total: number, unit: string): string {
  if (total === 0) return `0 ${unit}`
  return `Menampilkan ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} dari ${total} ${unit}`
}

/** The search after a change: anything but paging starts again at page 1, and empty values and defaults leave the URL. */
export function nextSearch<S extends ListSearch>(prev: S, patch: Partial<S>, defaultSort: string): S {
  const next: Record<string, unknown> = { ...prev, page: undefined, ...patch }
  for (const [k, v] of Object.entries(next)) {
    const isDefault = (k === 'page' && v === 1) || (k === 'sort' && v === defaultSort) || (k === 'dir' && v === 'asc')
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0) || isDefault) delete next[k]
  }
  return next as S
}

/** The API's filter from the URL state: `q` is the API's `search`, and paging and sorting are sent apart. */
export function apiFilter<S extends ListSearch>(s: S) {
  const { q, page: _page, sort: _sort, dir: _dir, ...facets } = s
  return { search: q, ...facets }
}

/** Clicking the sorted column again flips it; another column starts ascending. */
export const sortChange = <K extends string>(cur: { sort?: K; dir?: Dir }, key: K, defaultSort: K | ''): { sort: K; dir: Dir } => ({
  sort: key,
  dir: key === (cur.sort ?? defaultSort) && (cur.dir ?? 'asc') === 'asc' ? 'desc' : 'asc',
})

/**
 * The box text after the URL's search `q` changed, or null when the change is the box's own (`sent`, the search it last
 * wrote). Any other change came from outside, the sidebar link or Back, and the box takes it, so it and a download
 * match the table (SAK-29).
 */
export const outsideSearch = (q: string | undefined, sent: string): string | null => ((q ?? '') === sent ? null : (q ?? ''))
