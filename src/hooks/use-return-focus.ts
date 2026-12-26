import { useRef } from 'react'
import { type FocusRef, returnTarget } from '@/lib/return-focus'

const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
// A bulk bar's button, or a row that left the list, leaves nothing to return to: the list's search box (ListSearch) is the next best place
const LIST_SEARCH = 'input[data-list-search]'
const INTERACTIVE = 'button, a[href], input, select, textarea, [role="button"], [role="combobox"]'

const refFor = (el: HTMLElement | null): FocusRef<HTMLElement> => {
  const row = el?.closest('tr')
  return { el, neighbour: (row?.nextElementSibling ?? row?.previousElementSibling ?? null) as HTMLElement | null }
}

// The last control the person used, with its row's neighbour, remembered while it is still there. A dialog often opens
// after the control stopped being the active element: from a row menu (Radix closes the menu in the same batch, and the
// item is about to vanish) or after an async step (the active element is then body). A press inside a menu keeps the
// menu's own button.
let last: FocusRef<HTMLElement> = { el: null, neighbour: null }
if (typeof document !== 'undefined') {
  const remember = (e: Event) => {
    const t = e.target instanceof Element ? e.target : null
    if (!t || t.closest('[role="menu"], [data-slot="dialog-content"], [data-slot="alert-dialog-content"], [data-slot="popover-content"]')) return
    const el = t.closest<HTMLElement>(INTERACTIVE)
    if (el) last = refFor(el)
  }
  document.addEventListener('pointerdown', remember, true)
  document.addEventListener('keydown', remember, true)
}

/**
 * Where a dialog sends focus when it closes: the control that opened it, or the next row when that row left the list
 * (a student who just moved to another Magang list). Dialogs here are controlled, with no DialogTrigger, so Radix can't
 * find the opener itself. Spread the result on the Radix content; it reads the opener as the dialog opens.
 */
export function useReturnFocus(own: { onOpenAutoFocus?: (e: Event) => void; onCloseAutoFocus?: (e: Event) => void }) {
  // Read while the dialog first renders: Radix skips onOpenAutoFocus when a field inside (autoFocus) already took focus,
  // and by then the opener is no longer the active element
  const from = useRef<FocusRef<HTMLElement> | null>(null)
  // oxlint-disable-next-line react/refs -- lazy init, once on the first render: it must read the opener before autoFocus moves focus
  if (from.current === null && typeof document !== 'undefined') {
    const active = document.activeElement as HTMLElement | null
    // body, something inside a menu, or inside a dialog is no opener: use the last control pressed
    const usable = active && active !== document.body && !active.closest('[role="menu"], [role="dialog"], [role="alertdialog"]')
    from.current = usable ? refFor(active) : last
  }
  return {
    onOpenAutoFocus: (e: Event) => own.onOpenAutoFocus?.(e),
    onCloseAutoFocus: (e: Event) => {
      own.onCloseAutoFocus?.(e)
      if (e.defaultPrevented) return
      const opener = from.current ?? { el: null, neighbour: null }
      const within = (row: HTMLElement) => row.querySelector<HTMLElement>(FOCUSABLE) ?? row
      const target = returnTarget(opener, (x) => x.isConnected, within, () => document.querySelector<HTMLElement>(LIST_SEARCH))
      if (!target) return
      e.preventDefault()
      target.focus()
      // The list often refetches after the dialog closes and drops the opener's row: then focus moves to the next row (the search box after the last one), not to body
      if (target === opener.el && opener.el.closest('tr')) {
        const stop = setTimeout(() => watch.disconnect(), 5000)
        const watch = new MutationObserver(() => {
          if (opener.el?.isConnected) return
          watch.disconnect()
          clearTimeout(stop)
          if (document.activeElement && document.activeElement !== document.body) return
          const next = returnTarget({ el: null, neighbour: opener.neighbour }, (x) => x.isConnected, within, () => document.querySelector<HTMLElement>(LIST_SEARCH))
          next?.focus()
        })
        watch.observe(document.body, { childList: true, subtree: true })
      }
    },
  }
}
