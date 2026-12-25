/**
 * The ticked rows by id, each as the page had it when it was ticked: a ticked row can sit on another page, where only this
 * remembers it. Undefined for one no page has shown (a student skipped after "Pilih semua").
 */
export type Ticks<T> = Map<string, T | undefined>

// The rules for ticked rows on a server-paged list (useRowSelection is the React side). `all` means every row of the
// current search and filter; ticks belong to one search and filter (`key`), so changing either starts with none ticked.
// `page` below is the rows on screen, by id.
export type Picked<T> = { key: string; rows: Ticks<T>; all: boolean }

export const emptyPick = <T>(key: string): Picked<T> => ({ key, rows: new Map(), all: false })

/** The ticks for this search and filter: the ones kept, or none when they were made under another. */
export const forFilter = <T>(picked: Picked<T>, key: string): Picked<T> => (picked.key === key ? picked : emptyPick(key))

/** One row ticked or unticked, as new ticks. */
export function toggled<T>(ticks: Ticks<T>, id: string, page: Map<string, T>): Ticks<T> {
  const next = new Map(ticks)
  if (!next.delete(id)) next.set(id, page.get(id))
  return next
}

/** The ticks without one row, or null when it wasn't ticked (nothing to change). */
export function without<T>(ticks: Ticks<T>, id: string): Ticks<T> | null {
  if (!ticks.has(id)) return null
  const next = new Map(ticks)
  next.delete(id)
  return next
}

/** The page checkbox: every row on this page ticked or unticked; ticks on other pages stay. */
export function pageToggled<T>(ticks: Ticks<T>, page: Map<string, T>, checked: boolean): Ticks<T> {
  const next = new Map(ticks)
  for (const [id, row] of page) {
    if (checked) next.set(id, row)
    else next.delete(id)
  }
  return next
}

/** The ticks become exactly these rows. */
export const pickedOnly = <T>(ticks: Ticks<T>, ids: string[], page: Map<string, T>): Ticks<T> => new Map(ids.map((id) => [id, page.get(id) ?? ticks.get(id)]))

/** The ticked rows there is data for: as this page has them now, else as they were when ticked. */
export const knownRows = <T>(ticks: Ticks<T>, page: Map<string, T>): T[] => [...ticks].flatMap(([id, row]) => page.get(id) ?? row ?? [])

/** How many are picked, whether this page is fully ticked, and whether "Pilih semua N" is worth offering. */
export function countOf(picked: Picked<unknown>, pageIds: string[], total: number) {
  const pageSelected = pageIds.length > 0 && pageIds.every((id) => picked.rows.has(id))
  return { count: picked.all ? total : picked.rows.size, pageSelected, canSelectAll: !picked.all && pageSelected && total > pageIds.length }
}
