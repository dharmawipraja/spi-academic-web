import { useRef } from 'react'
import { type FocusRef, returnTarget } from '@/lib/return-focus'

const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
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
  const from = useRef<FocusRef<HTMLElement>>({ el: null, neighbour: null })
  return {
    onOpenAutoFocus: (e: Event) => {
      const active = document.activeElement as HTMLElement | null
      // body, or something inside a menu, is no opener: use the last control pressed
      const usable = active && active !== document.body && !active.closest('[role="menu"]')
      from.current = usable ? refFor(active) : last
      own.onOpenAutoFocus?.(e)
    },
    onCloseAutoFocus: (e: Event) => {
      own.onCloseAutoFocus?.(e)
      if (e.defaultPrevented) return
      const target = returnTarget(from.current, (x) => x.isConnected, (row) => row.querySelector<HTMLElement>(FOCUSABLE) ?? row)
      if (!target) return
      e.preventDefault()
      target.focus()
    },
  }
}
