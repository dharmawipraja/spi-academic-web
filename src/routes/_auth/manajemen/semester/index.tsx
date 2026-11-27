import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { TermsPage } from '@/features/terms/terms-page'
import { listSearchShape, loose, sortParam } from '@/lib/list-search'

export const Route = createFileRoute('/_auth/manajemen/semester/')({ validateSearch: (s) => z.object({ sort: sortParam(['name', 'startsOn']), dir: listSearchShape.dir, page: listSearchShape.page, baru: loose(z.boolean()) }).parse(s), component: TermsPage })
