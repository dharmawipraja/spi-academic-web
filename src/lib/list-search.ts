import { useEffect, useRef, useState } from 'react'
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

/**
 * Reads and changes a list page's URL state. `update` writes the route's search, e.g. with its navigate. `defaultSort` ''
 * means no column is sorted until one is clicked: the API's own order stays.
 */
export function useListSearch<S extends ListSearch, D extends NonNullable<S['sort']> | '' = NonNullable<S['sort']>>(search: S, update: (fn: (prev: S) => S) => void, defaultSort: D) {
  const [text, setText] = useState(search.q ?? '')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // The search this box last wrote to the URL
  const sent = useRef(search.q ?? '')
  useEffect(() => () => clearTimeout(timer.current), [])
  // A search the box didn't write replaces its text, and a search still waiting out its 300 ms is dropped
  useEffect(() => {
    const next = outsideSearch(search.q, sent.current)
    if (next === null) return
    clearTimeout(timer.current)
    sent.current = next
    setText(next)
  }, [search.q])
  const set = (patch: Partial<S>) => update((prev) => nextSearch(prev, patch, defaultSort))
  const sendQ = (q: string) => {
    sent.current = q
    set({ q } as Partial<S>)
  }

  return {
    text,
    sort: (search.sort ?? defaultSort) as NonNullable<S['sort']> | (D extends '' ? '' : never),
    dir: search.dir ?? 'asc',
    page: search.page ?? 1,
    set,
    // The box shows every keystroke; the URL, and so the query, follows 300 ms after the last one
    setText: (v: string) => {
      setText(v)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => sendQ(v.trim()), 300)
    },
    // A search still waiting out its 300 ms is applied now, and returned, so a download pressed right after typing gets
    // what the box shows and the table catches up to the same rows
    flush: (): string | undefined => {
      clearTimeout(timer.current)
      const q = text.trim()
      if (q !== (search.q ?? '')) sendQ(q)
      return q || undefined
    },
    toggle: (key: FacetKeys<S>, value: string) => {
      const cur = (search[key] ?? []) as readonly string[]
      set({ [key]: cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value] } as Partial<S>)
    },
    sortBy: (key: NonNullable<S['sort']>) => set(sortChange(search, key, defaultSort) as Partial<S>),
    setPage: (page: number) => set({ page } as Partial<S>),
    clearFilters: (keys: readonly FacetKeys<S>[]) => set(Object.fromEntries(keys.map((k) => [k, undefined])) as Partial<S>),
    // Search and filters go; the sort stays
    clearAll: () => {
      clearTimeout(timer.current)
      setText('')
      sent.current = ''
      update((prev) => nextSearch({ sort: prev.sort, dir: prev.dir } as S, {}, defaultSort))
    },
  }
}
