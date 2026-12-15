import type { Dir } from './list-search'

// Text as Indonesian readers order it, with numbers inside text in number order (MK2 before MK10), case ignored
const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' })

export type SortValue = string | number | null | undefined

/** A header cell's aria-sort: set only on the sorted column */
export const sortAria = (sorted: boolean, dir?: Dir) => (sorted ? (dir === 'desc' ? 'descending' : 'ascending') : undefined)

/** Rows ordered by `value`, empty values last either way; rows that tie keep the order they came in. */
export function sortRows<T>(rows: readonly T[], value: (row: T) => SortValue, dir: Dir): T[] {
  const sign = dir === 'desc' ? -1 : 1
  const empty = (v: SortValue) => v === null || v === undefined || v === ''
  return rows
    .map((row, i) => ({ row, i, v: value(row) }))
    .sort((a, b) => {
      if (empty(a.v) || empty(b.v)) return Number(empty(a.v)) - Number(empty(b.v)) || a.i - b.i
      const c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : collator.compare(String(a.v), String(b.v))
      return c * sign || a.i - b.i
    })
    .map((x) => x.row)
}
