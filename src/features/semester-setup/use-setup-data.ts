import { useQuery } from '@tanstack/react-query'
import { useTermOfferings } from '@/features/offerings/use-term-offerings'
import { api, unwrap } from '@/lib/api/client'

export function useSetupData(termId: string) {
  // shortcut: terms come from the list, add GET /terms/{id} if the list ever pages
  const terms = useQuery({
    queryKey: ['terms', 'all'],
    queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { pageSize: 100 } } })),
  })
  const plan = useQuery({
    queryKey: ['class-offerings', 'plan', termId],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/plan', { params: { query: { termId } } })),
  })
  const offerings = useTermOfferings(termId)
  return {
    term: terms.data?.items.find((t) => t.id === termId),
    terms: terms.data?.items,
    plan: plan.data?.items,
    offerings: offerings.data,
    anyActiveTerm: !!terms.data?.items.some((t) => t.isActive),
    isLoading: terms.isLoading || plan.isLoading || offerings.isLoading,
    error: terms.error ?? plan.error ?? offerings.error,
  }
}
