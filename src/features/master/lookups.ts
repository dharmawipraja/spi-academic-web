import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'

export const useJurusan = () =>
  useQuery({
    queryKey: ['jurusan'],
    queryFn: async () => unwrap(await api.GET('/api/jurusan', { params: { query: { pageSize: 100 } } })),
  })

// Active dosen only; a student's inactive pembimbing is added to the options by the form
// Off for roles that may not list lecturers, so they don't fetch a 403
export const useLecturers = (enabled = true) =>
  useQuery({
    queryKey: ['lecturers', 'all'],
    enabled,
    queryFn: async () => unwrap(await api.GET('/api/lecturers', { params: { query: { pageSize: 100 } } })),
  })

export type CohortFilter = { jurusanId?: string; level?: 'd1' | 'd2' | 'd3' }

export const useCohorts = (filter?: CohortFilter) =>
  useQuery({
    queryKey: ['cohorts', filter],
    queryFn: async () => unwrap(await api.GET('/api/cohorts', { params: { query: { ...filter, pageSize: 100 } } })),
  })
