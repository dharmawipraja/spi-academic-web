import { useQuery } from '@tanstack/react-query'
import { useDebounced } from '@/hooks/use-debounced'
import { api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'

// Active dosen, each with `supervising`: how many students they supervise now. `all` adds the inactive ones (an ended
// magang's Perbaiki), each marked `active: false`.
export const useLecturers = ({ all }: { all?: boolean } = {}) =>
  useQuery({
    queryKey: ['lecturers', all ? 'all' : 'active'],
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/lecturers', { params: { query: { page, pageSize: 100, ...(all ? { all: '1' as const } : {}) } } }))),
  })

// Active dosen by name, for picking one for a mata kuliah: those with it on their list come first, marked `teaches`.
// `search` is what the list answers, a moment behind the typing.
export function useLecturerSearch(courseId: string, input: string, enabled = true) {
  const search = useDebounced(input.trim())
  const { data } = useQuery({
    // Its own key part: ['lecturers', 'all' | 'active'] is the pickers' list, which a search for "all" would otherwise read
    queryKey: ['lecturers', 'search', courseId, search],
    enabled,
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/lecturers', { params: { query: { search: search || undefined, courseId, page, pageSize: 100 } } }))),
  })
  return { data, search }
}
