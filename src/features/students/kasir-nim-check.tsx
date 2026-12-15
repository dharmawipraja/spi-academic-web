import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { api, unwrap } from '@/lib/api/client'
import { kasirNimNote, sameNim } from '@/lib/kasir-nim'
import { useDebounced } from '@/hooks/use-debounced'

// The same shape the API accepts for a NIM; anything else is not worth asking kasir about
const NIM_SHAPE = /^[A-Za-z0-9][A-Za-z0-9./-]{2,19}$/

// Under a NIM field: whether kasir has the NIM, once typing pauses. It never blocks a save; with `locked` (the student
// matched kasir) it says when the API will refuse the new NIM. The student's own `currentNim` gets no line.
export function KasirNimCheck({ nim, onFound, locked, currentNim }: { nim: string; onFound?: (r: { name: string }) => void; locked?: boolean; currentNim?: string }) {
  const typed = nim.trim()
  const debounced = useDebounced(typed, 500)
  const valid = NIM_SHAPE.test(debounced) && !(currentNim !== undefined && sameNim(debounced, currentNim))
  const lookup = useQuery({
    queryKey: ['kasir-account', debounced],
    enabled: valid,
    // Advisory only: a failed lookup just leaves the line out, it never blocks a save
    meta: { errorToast: false },
    queryFn: async () => unwrap(await api.GET('/api/kasir-accounts', { params: { query: { nim: debounced } } })),
  })
  // Report each found NIM once, not on every refetch or re-render
  const reported = useRef<string | undefined>(undefined)
  const data = valid ? lookup.data : undefined
  useEffect(() => {
    if (data?.status === 'found' && reported.current !== debounced) {
      reported.current = debounced
      onFound?.({ name: data.name })
    }
  }, [data, debounced, onFound])

  // Only about the NIM in the field now: a line about the one typed before never shows while the next one waits
  const note = debounced === typed ? kasirNimNote(data, locked) : null
  return (
    <p aria-live="polite" className="text-sm wrap-break-word empty:hidden">
      {note && <span className={note.tone === 'warn' ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}>{note.text}</span>}
    </p>
  )
}
