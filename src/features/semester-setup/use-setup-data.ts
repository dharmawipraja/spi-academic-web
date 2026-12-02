import { useQuery } from '@tanstack/react-query'
import { usePlan, useTermOfferings } from '@/features/offerings/use-term-offerings'
import { api, unwrap } from '@/lib/api/client'

export function useSetupData(termId: string | undefined, enabled = true) {
  // shortcut: terms come from the list, add GET /terms/{id} if the list ever pages
  const terms = useQuery({
    queryKey: ['terms', 'all'],
    enabled,
    queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { pageSize: 100 } } })),
  })
  const plan = usePlan(termId, enabled)
  const offerings = useTermOfferings(termId, enabled)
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

/** In house students with no kelas: they get no kelas kuliah, so Siapkan semester says so before its steps */
export function useStudentsWithoutKelas(enabled = true) {
  return useQuery({
    queryKey: ['students', 'without-kelas'],
    enabled,
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query: { status: ['in_house'], kelas: ['none'], pageSize: 1 } } })).total,
  })
}
