import { createFileRoute } from '@tanstack/react-router'
import { MagangPage } from '@/features/magang/magang-page'
import { magangSearch } from '@/lib/student-filter'

export const Route = createFileRoute('/_auth/manajemen/magang')({ validateSearch: (s) => magangSearch.parse(s), component: MagangPage })
