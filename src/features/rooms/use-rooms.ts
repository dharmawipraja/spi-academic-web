import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'

// shortcut: one page of 100 rooms; a campus has far fewer, add paging if that changes
// active: only rooms still in use, for the pickers (pickerRooms adds back one a row already has); every room otherwise
export const useRooms = (active = false) =>
  useQuery({
    queryKey: ['rooms', active ? 'active' : 'all'],
    queryFn: async () => unwrap(await api.GET('/api/rooms', { params: { query: { pageSize: 100, ...(active && { active: '1' as const }) } } })),
  })
