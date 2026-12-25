import { useLayoutEffect } from 'react'

// Tells the page that something typed here is unsaved, so it can ask before closing or replacing it. Gone means nothing
// is left unsaved, whichever way it closed. A layout effect: the page knows before the next key, so an Escape right after
// the first letter still asks.
export function useReportDirty(dirty: boolean, onDirtyChange: (dirty: boolean) => void) {
  useLayoutEffect(() => {
    onDirtyChange(dirty)
    return () => onDirtyChange(false)
  }, [dirty, onDirtyChange])
}
