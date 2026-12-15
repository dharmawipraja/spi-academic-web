import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'

export const useJurusan = () =>
  useQuery({
    queryKey: ['jurusan'],
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/jurusan', { params: { query: { page, pageSize: 100 } } }))),
  })
