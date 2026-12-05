// Every page of a paged list, shaped like one page, so a picker shows the whole list before anything is typed.
// shortcut: pages of 100 one after another; fine for a few hundred rows, add an unpaged endpoint when a list outgrows that.
export async function loadAll<T>(fetchPage: (page: number) => Promise<{ items: T[]; total: number }>) {
  const items: T[] = []
  for (let page = 1; ; page++) {
    const r = await fetchPage(page)
    items.push(...r.items)
    if (items.length >= r.total || r.items.length === 0) return { items, total: items.length }
  }
}
