import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'

// shortcut: one page of 100 rooms; a campus has far fewer, add paging if that changes
export const useRooms = () =>
  useQuery({ queryKey: ['rooms'], queryFn: async () => unwrap(await api.GET('/api/rooms', { params: { query: { pageSize: 100 } } })) })
