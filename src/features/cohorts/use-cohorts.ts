import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'

type CohortFilter = { jurusanId?: string }

export const useCohorts = (filter?: CohortFilter) =>
  useQuery({
    queryKey: ['cohorts', filter],
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/cohorts', { params: { query: { ...filter, page, pageSize: 100 } } }))),
  })
