import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { TermsPage } from '@/features/terms/terms-page'
import { listSearchShape, loose } from '@/lib/list-search'

export const Route = createFileRoute('/_auth/manajemen/semester/')({ validateSearch: (s) => z.object({ page: listSearchShape.page, baru: loose(z.boolean()) }).parse(s), component: TermsPage })
