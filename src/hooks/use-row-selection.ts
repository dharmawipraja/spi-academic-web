import { useState } from 'react'

type Picked = { key: string; ids: Set<string>; all: boolean }

/**
 * Rows ticked for a bulk action on a server-paged list. `all` means every row of the current search and filter.
 * Ticked rows belong to one search and filter (`filterKey`), so changing either starts with none ticked.
 */
export function useRowSelection<T>(filterKey: string, rows: T[], rowKey: (row: T) => string, total: number) {
  const [picked, setPicked] = useState<Picked>({ key: filterKey, ids: new Set(), all: false })
  const selection: Picked = picked.key === filterKey ? picked : { key: filterKey, ids: new Set(), all: false }
  const select = (next: Partial<Picked>) => setPicked({ ...selection, ...next })
  const pageSelected = rows.length > 0 && rows.every((r) => selection.ids.has(rowKey(r)))
  return {
    ids: selection.ids,
    all: selection.all,
    count: selection.all ? total : selection.ids.size,
    canSelectAll: !selection.all && pageSelected && total > rows.length,
    selectAll: () => select({ all: true }),
    clear: () => select({ ids: new Set(), all: false }),
    toggle: (id: string) => {
      const ids = new Set(selection.ids)
      if (!ids.delete(id)) ids.add(id)
      select({ ids })
    },
    // Unticks one row, if ticked: a student acted on alone may leave the list, and must not ride along in the next bulk action
    drop: (id: string) => {
      const ids = new Set(selection.ids)
      if (ids.delete(id)) select({ ids })
    },
    // The selection becomes exactly these rows (the students a bulk action skipped)
    pick: (ids: string[]) => select({ ids: new Set(ids), all: false }),
    togglePage: (checked: boolean) => {
      const ids = new Set(selection.ids)
      for (const r of rows) {
        if (checked) ids.add(rowKey(r))
        else ids.delete(rowKey(r))
      }
      select({ ids })
    },
  }
}
