import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'

// Every semester in one list, for the pages that look a term up or show the active one. Shortcut: one page of 100 (two
// semesters a year); add GET /terms/{id} if the list ever pages
export const useAllTerms = (enabled = true) =>
  useQuery({
    queryKey: ['terms', 'all'],
    enabled,
    queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { pageSize: 100 } } })),
  })
