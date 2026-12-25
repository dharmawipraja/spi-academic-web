import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'

// Keys avoid 'me', which is the session query and has its errors silenced.
export const useMyTeaching = () =>
  useQuery({ queryKey: ['my-teaching'], queryFn: async () => unwrap(await api.GET('/api/me/teaching')) })
export const useMyKrs = () => useQuery({ queryKey: ['my-krs'], queryFn: async () => unwrap(await api.GET('/api/me/krs')) })
export const useMyGraduation = () => useQuery({ queryKey: ['my-graduation'], queryFn: async () => unwrap(await api.GET('/api/me/graduation')) })
export const useMyAbsensi = (termId?: string) =>
  useQuery({ queryKey: ['my-absensi', termId ?? null], queryFn: async () => unwrap(await api.GET('/api/me/absensi', { params: { query: termId ? { termId } : {} } })) })
export const useMyNilai = () => useQuery({ queryKey: ['my-nilai'], queryFn: async () => unwrap(await api.GET('/api/me/nilai-saya')) })
export const useMyMeetingsAhead = () => useQuery({ queryKey: ['my-meetings-ahead'], queryFn: async () => unwrap(await api.GET('/api/me/meetings-ahead')) })
export const useMyMagang = () => useQuery({ queryKey: ['my-magang'], queryFn: async () => unwrap(await api.GET('/api/me/magang')) })
export const useMyDataDiri = (opts: { refetchOnWindowFocus?: false; refetchOnReconnect?: false } = {}) => useQuery({ ...opts, queryKey: ['my-data-diri'], queryFn: async () => unwrap(await api.GET('/api/me/data-diri')) })
