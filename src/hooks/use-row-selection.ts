import { useState } from 'react'
import { type Picked, countOf, emptyPick, forFilter, knownRows, pageToggled, pickedOnly, toggled, without } from '@/lib/row-selection'

/**
 * Rows ticked for a bulk action on a server-paged list. `all` means every row of the current search and filter.
 * Ticked rows belong to one search and filter (`filterKey`), so changing either starts with none ticked.
 * The rules are in lib/row-selection, with their tests.
 */
export function useRowSelection<T extends object>(filterKey: string, rows: T[], rowKey: (row: T) => string, total: number) {
  const [picked, setPicked] = useState<Picked<T>>(() => emptyPick(filterKey))
  const selection = forFilter(picked, filterKey)
  const select = (next: Partial<Picked<T>>) => setPicked({ ...selection, ...next })
  const page = new Map(rows.map((r) => [rowKey(r), r]))
  const { count, canSelectAll } = countOf(selection, [...page.keys()], total)
  return {
    ids: new Set(selection.rows.keys()),
    // The ticked rows themselves, other pages' included, less any the page never showed; with `all`, only the ones ticked before it
    known: knownRows(selection.rows, page),
    all: selection.all,
    count,
    canSelectAll,
    selectAll: () => select({ all: true }),
    clear: () => select({ rows: new Map(), all: false }),
    toggle: (id: string) => select({ rows: toggled(selection.rows, id, page) }),
    // Unticks one row, if ticked: a student acted on alone may leave the list, and must not ride along in the next bulk action
    drop: (id: string) => {
      const kept = without(selection.rows, id)
      if (kept) select({ rows: kept })
    },
    // The selection becomes exactly these rows (the students a bulk action skipped)
    pick: (ids: string[]) => select({ rows: pickedOnly(selection.rows, ids, page), all: false }),
    togglePage: (checked: boolean) => select({ rows: pageToggled(selection.rows, page, checked) }),
  }
}
