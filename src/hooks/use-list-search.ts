import { useEffect, useRef, useState } from 'react'
import { type FacetKeys, type ListSearch, nextSearch, outsideSearch, sortChange } from '@/lib/list-search'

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
