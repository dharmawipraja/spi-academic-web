import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'
import type { Level } from '@/lib/labels'
import { useDebounced } from '@/lib/use-debounced'

export const useJurusan = () =>
  useQuery({
    queryKey: ['jurusan'],
    queryFn: async () => unwrap(await api.GET('/api/jurusan', { params: { query: { pageSize: 100 } } })),
  })

// Active dosen, each with `supervising`: how many students they supervise now. `all` adds the inactive ones (an ended
// magang's Perbaiki), each marked `active: false`.
export const useLecturers = ({ all }: { all?: boolean } = {}) =>
  useQuery({
    queryKey: ['lecturers', all ? 'all' : 'active'],
    queryFn: async () => unwrap(await api.GET('/api/lecturers', { params: { query: { pageSize: 100, ...(all ? { all: '1' as const } : {}) } } })),
  })

// Mitra for a Tempat magang picker; the server searches by name, so there is no cap on the list. Typing is debounced here.
export const usePartnerOptions = (search: string) => {
  const q = useDebounced(search.trim())
  return useQuery({
    queryKey: ['partners', 'options', q],
    placeholderData: keepPreviousData,
    queryFn: async () => unwrap(await api.GET('/api/partners/options', { params: { query: { pageSize: 50, ...(q ? { search: q } : {}) } } })),
  })
}

export type CohortFilter = { jurusanId?: string; level?: Level }

export const useCohorts = (filter?: CohortFilter) =>
  useQuery({
    queryKey: ['cohorts', filter],
    queryFn: async () => unwrap(await api.GET('/api/cohorts', { params: { query: { ...filter, pageSize: 100 } } })),
  })
