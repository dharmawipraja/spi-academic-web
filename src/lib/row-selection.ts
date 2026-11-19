// The rules for ticked rows on a server-paged list (useRowSelection is the React side). `all` means every row of the
// current search and filter; ticks belong to one search and filter (`key`), so changing either starts with none ticked.
export type Picked = { key: string; ids: Set<string>; all: boolean }

export const emptyPick = (key: string): Picked => ({ key, ids: new Set(), all: false })

/** The ticks for this search and filter: the ones kept, or none when they were made under another. */
export const forFilter = (picked: Picked, key: string): Picked => (picked.key === key ? picked : emptyPick(key))

/** One row ticked or unticked, as a new set. */
export function toggled(ids: Set<string>, id: string): Set<string> {
  const next = new Set(ids)
  if (!next.delete(id)) next.add(id)
  return next
}

/** The ticks without one row, or null when it wasn't ticked (nothing to change). */
export function without(ids: Set<string>, id: string): Set<string> | null {
  if (!ids.has(id)) return null
  const next = new Set(ids)
  next.delete(id)
  return next
}

/** The page checkbox: every row on this page ticked or unticked; ticks on other pages stay. */
export function pageToggled(ids: Set<string>, pageIds: string[], checked: boolean): Set<string> {
  const next = new Set(ids)
  for (const id of pageIds) {
    if (checked) next.add(id)
    else next.delete(id)
  }
  return next
}

/** How many are picked, whether this page is fully ticked, and whether "Pilih semua N" is worth offering. */
export function countOf(picked: Picked, pageIds: string[], total: number) {
  const pageSelected = pageIds.length > 0 && pageIds.every((id) => picked.ids.has(id))
  return { count: picked.all ? total : picked.ids.size, pageSelected, canSelectAll: !picked.all && pageSelected && total > pageIds.length }
}
