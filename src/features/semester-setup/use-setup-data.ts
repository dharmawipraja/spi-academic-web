import { useQuery } from '@tanstack/react-query'
import { usePlan, useTermOfferings } from '@/features/offerings/use-term-offerings'
import { api, unwrap } from '@/lib/api/client'
import { loadError } from '@/lib/query-state'
import { useAllTerms } from '@/features/terms/use-all-terms'

export function useSetupData(termId: string | undefined, enabled = true) {
  const terms = useAllTerms(enabled)
  const plan = usePlan(termId, enabled)
  const offerings = useTermOfferings(termId, enabled)
  return {
    term: terms.data?.items.find((t) => t.id === termId),
    terms: terms.data?.items,
    plan: plan.data?.items,
    offerings: offerings.data,
    anyActiveTerm: !!terms.data?.items.some((t) => t.isActive),
    isLoading: terms.isLoading || plan.isLoading || offerings.isLoading,
    // Not a failed reload: the steps stay with what they hold (an open panel, a semester picked)
    error: loadError(terms, plan, offerings),
  }
}

/** In house students with no kelas: they get no kelas kuliah, so Siapkan semester says so before its steps */
export function useStudentsWithoutKelas(enabled = true) {
  return useQuery({
    queryKey: ['students', 'without-kelas'],
    enabled,
    queryFn: async () => unwrap(await api.GET('/api/students/count', { params: { query: { status: ['in_house'], kelas: ['none'] } } })).total,
  })
}
