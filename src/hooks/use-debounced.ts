import { useEffect, useMemo, useState } from 'react'

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

/**
 * An object built anew on every render, debounced by its JSON text: debounced as the object itself, each render's new
 * value restarted the timer (and re-rendered) forever. The same object comes back while the text holds.
 */
export function useDebouncedJson<T>(value: T, ms = 300): T {
  const text = useDebounced(JSON.stringify(value), ms)
  return useMemo(() => JSON.parse(text) as T, [text])
}
