import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'

export const useJurusan = () =>
  useQuery({
    queryKey: ['jurusan'],
    queryFn: async () => unwrap(await api.GET('/api/jurusan', { params: { query: { pageSize: 100 } } })),
  })

// Active dosen only, each with `supervising`: how many Training students they supervise. A student's inactive pembimbing
// is added to the options by the picker.
// Off for roles that may not list lecturers, so they don't fetch a 403
export const useLecturers = (enabled = true) =>
  useQuery({
    queryKey: ['lecturers', 'all'],
    enabled,
    queryFn: async () => unwrap(await api.GET('/api/lecturers', { params: { query: { pageSize: 100 } } })),
  })

// Partner names for a Tempat OJT picker. Off for roles that may not list them, so they don't fetch a 403.
// shortcut: the first 100 partners by name; give the pickers a search box if SPI ever has more
export const usePartnerOptions = (enabled = true) =>
  useQuery({
    queryKey: ['partners', 'options'],
    enabled,
    queryFn: async () => unwrap(await api.GET('/api/partners/options', { params: { query: { pageSize: 100 } } })),
  })

export type CohortFilter = { jurusanId?: string; level?: 'd1' | 'd2' | 'd3' }

export const useCohorts = (filter?: CohortFilter) =>
  useQuery({
    queryKey: ['cohorts', filter],
    queryFn: async () => unwrap(await api.GET('/api/cohorts', { params: { query: { ...filter, pageSize: 100 } } })),
  })
