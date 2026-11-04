import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'

export const useJurusan = () =>
  useQuery({
    queryKey: ['jurusan'],
    queryFn: async () => unwrap(await api.GET('/api/jurusan', { params: { query: { pageSize: 100 } } })),
  })

export type CohortFilter = { jurusanId?: string; level?: 'd1' | 'd2' | 'd3' }

export const useCohorts = (filter?: CohortFilter) =>
  useQuery({
    queryKey: ['cohorts', filter],
    queryFn: async () => unwrap(await api.GET('/api/cohorts', { params: { query: { ...filter, pageSize: 100 } } })),
  })
