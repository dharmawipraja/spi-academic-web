import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'
import { useDebounced } from '@/lib/use-debounced'

export const useJurusan = () =>
  useQuery({
    queryKey: ['jurusan'],
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/jurusan', { params: { query: { page, pageSize: 100 } } }))),
  })

// Active dosen, each with `supervising`: how many students they supervise now. `all` adds the inactive ones (an ended
// magang's Perbaiki), each marked `active: false`.
export const useLecturers = ({ all }: { all?: boolean } = {}) =>
  useQuery({
    queryKey: ['lecturers', all ? 'all' : 'active'],
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/lecturers', { params: { query: { page, pageSize: 100, ...(all ? { all: '1' as const } : {}) } } }))),
  })

// Mitra for a Tempat magang picker, all of them until something is typed; the server searches by name. Typing is debounced here.
export const usePartnerOptions = (search: string) => {
  const q = useDebounced(search.trim())
  return useQuery({
    queryKey: ['partners', 'options', q],
    placeholderData: keepPreviousData,
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/partners/options', { params: { query: { page, pageSize: 100, ...(q ? { search: q } : {}) } } }))),
  })
}

export type CohortFilter = { jurusanId?: string }

export const useCohorts = (filter?: CohortFilter) =>
  useQuery({
    queryKey: ['cohorts', filter],
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/cohorts', { params: { query: { ...filter, page, pageSize: 100 } } }))),
  })
