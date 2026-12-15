import { useState } from 'react'
import { type Dir, sortChange } from '@/lib/list-search'
import { type SortValue, sortRows } from '@/lib/sort-rows'

/**
 * A short list sorted in the browser (the API sends all of it): the sorted column, its direction, and the rows in that order.
 * No column is sorted until one is clicked, so the rows keep the API's order; clicking it again flips it.
 */
export function useRowSort<T, K extends string>(rows: readonly T[], values: Record<K, (row: T) => SortValue>) {
  const [state, setState] = useState<{ sort?: K; dir: Dir }>({ dir: 'asc' })
  return {
    sort: state.sort,
    dir: state.dir,
    sortBy: (key: K) => setState((s) => sortChange(s, key, '')),
    rows: state.sort ? sortRows(rows, values[state.sort], state.dir) : [...rows],
  }
}
