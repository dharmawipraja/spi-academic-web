import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useDebounced } from '@/hooks/use-debounced'
import { api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'

// Mitra for a Tempat magang picker, all of them until something is typed; the server searches by name. Typing is debounced here.
export const usePartnerOptions = (search: string) => {
  const q = useDebounced(search.trim())
  return useQuery({
    queryKey: ['partners', 'options', q],
    placeholderData: keepPreviousData,
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/partners/options', { params: { query: { page, pageSize: 100, ...(q ? { search: q } : {}) } } }))),
  })
}
