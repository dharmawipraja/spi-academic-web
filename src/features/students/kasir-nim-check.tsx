import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { api, unwrap } from '@/lib/api/client'
import { useDebounced } from '@/lib/use-debounced'

// The same shape the API accepts for a NIM; anything else is not worth asking kasir about
const NIM_SHAPE = /^[A-Za-z0-9][A-Za-z0-9./-]{2,19}$/

// Under a NIM field: whether kasir has the NIM, once typing pauses. Informational only; it never blocks a save.
export function KasirNimCheck({ nim, onFound }: { nim: string; onFound?: (r: { name: string }) => void }) {
  const debounced = useDebounced(nim.trim(), 500)
  const valid = NIM_SHAPE.test(debounced)
  const lookup = useQuery({
    queryKey: ['kasir-account', debounced],
    enabled: valid,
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

  let line: React.ReactNode = null
  if (data?.status === 'found') line = <span className="text-muted-foreground">Ada di kasir: {data.name}</span>
  else if (data?.status === 'missing') line = <span className="text-amber-700 dark:text-amber-400">NIM ini belum ada di kasir. Mahasiswa tetap bisa disimpan, tapi data pembayarannya belum bisa ditampilkan.</span>
  else if (data?.status === 'unavailable') line = <span className="text-muted-foreground">{data.message.replace(/\.$/, '')}. NIM belum dicek; mahasiswa tetap bisa disimpan.</span>
  return (
    <p aria-live="polite" className="text-sm break-words empty:hidden">
      {line}
    </p>
  )
}
