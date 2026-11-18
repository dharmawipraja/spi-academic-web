import { createFileRoute } from '@tanstack/react-router'
import { MagangPage } from '@/features/magang/magang-page'
import { searchForList } from '@/lib/magang'
import { magangSearch } from '@/lib/student-filter'

// A link keeps only the filters that apply to its list
export const Route = createFileRoute('/_auth/manajemen/magang')({
  validateSearch: (s) => {
    const parsed = magangSearch.parse(s)
    return searchForList(parsed, parsed.list ?? 'sedang')
  },
  component: MagangPage,
})
