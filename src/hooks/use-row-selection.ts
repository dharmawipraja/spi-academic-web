import { useState } from 'react'
import { type Picked, countOf, emptyPick, forFilter, pageToggled, toggled, without } from '@/lib/row-selection'

/**
 * Rows ticked for a bulk action on a server-paged list. `all` means every row of the current search and filter.
 * Ticked rows belong to one search and filter (`filterKey`), so changing either starts with none ticked.
 * The rules are in lib/row-selection, with their tests.
 */
export function useRowSelection<T>(filterKey: string, rows: T[], rowKey: (row: T) => string, total: number) {
  const [picked, setPicked] = useState<Picked>(() => emptyPick(filterKey))
  const selection = forFilter(picked, filterKey)
  const select = (next: Partial<Picked>) => setPicked({ ...selection, ...next })
  const pageIds = rows.map(rowKey)
  const { count, canSelectAll } = countOf(selection, pageIds, total)
  return {
    ids: selection.ids,
    all: selection.all,
    count,
    canSelectAll,
    selectAll: () => select({ all: true }),
    clear: () => select({ ids: new Set(), all: false }),
    toggle: (id: string) => select({ ids: toggled(selection.ids, id) }),
    // Unticks one row, if ticked: a student acted on alone may leave the list, and must not ride along in the next bulk action
    drop: (id: string) => {
      const ids = without(selection.ids, id)
      if (ids) select({ ids })
    },
    // The selection becomes exactly these rows (the students a bulk action skipped)
    pick: (ids: string[]) => select({ ids: new Set(ids), all: false }),
    togglePage: (checked: boolean) => select({ ids: pageToggled(selection.ids, pageIds, checked) }),
  }
}
