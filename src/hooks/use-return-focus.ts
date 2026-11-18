import { useRef } from 'react'

const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * Where a dialog sends focus when it closes: the control that opened it, or the next row when that row left the list
 * (a student who just moved to another Magang list). Dialogs here are controlled, with no DialogTrigger, so Radix can't
 * find the opener itself. Spread the result on the Radix content; it reads the opener as the dialog opens.
 */
export function useReturnFocus(own: { onOpenAutoFocus?: (e: Event) => void; onCloseAutoFocus?: (e: Event) => void }) {
  const from = useRef<{ opener: HTMLElement | null; neighbour: HTMLElement | null }>({ opener: null, neighbour: null })
  return {
    onOpenAutoFocus: (e: Event) => {
      const active = document.activeElement as HTMLElement | null
      // Opened from a row menu: the menu item is about to vanish, so the menu's own button is the opener
      const opener = active?.closest('[role="menu"]') ? document.querySelector<HTMLElement>('[aria-haspopup="menu"][aria-expanded="true"]') : active
      const row = opener?.closest('tr')
      from.current = { opener, neighbour: (row?.nextElementSibling ?? row?.previousElementSibling ?? null) as HTMLElement | null }
      own.onOpenAutoFocus?.(e)
    },
    onCloseAutoFocus: (e: Event) => {
      own.onCloseAutoFocus?.(e)
      if (e.defaultPrevented) return
      const { opener, neighbour } = from.current
      const target = opener?.isConnected ? opener : neighbour?.isConnected ? (neighbour.querySelector<HTMLElement>(FOCUSABLE) ?? neighbour) : null
      if (!target) return
      e.preventDefault()
      target.focus()
    },
  }
}
