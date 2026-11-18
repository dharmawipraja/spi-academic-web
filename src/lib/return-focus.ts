export type FocusRef<T> = { el: T | null; neighbour: T | null }

/** Where focus goes when a dialog closes: the control that opened it while it is still on the page, else the next row's control, else `fallback` (say the list's search box). */
export function returnTarget<T>(ref: FocusRef<T>, alive: (x: T) => boolean, within: (row: T) => T, fallback?: () => T | null): T | null {
  if (ref.el && alive(ref.el)) return ref.el
  if (ref.neighbour && alive(ref.neighbour)) return within(ref.neighbour)
  return fallback?.() ?? null
}
