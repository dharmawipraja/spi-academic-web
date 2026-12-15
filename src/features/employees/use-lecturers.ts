import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'

// Active dosen, each with `supervising`: how many students they supervise now. `all` adds the inactive ones (an ended
// magang's Perbaiki), each marked `active: false`.
export const useLecturers = ({ all }: { all?: boolean } = {}) =>
  useQuery({
    queryKey: ['lecturers', all ? 'all' : 'active'],
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/lecturers', { params: { query: { page, pageSize: 100, ...(all ? { all: '1' as const } : {}) } } }))),
  })
