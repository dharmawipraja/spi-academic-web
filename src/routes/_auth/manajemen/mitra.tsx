import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { PartnersPage } from '@/features/partners/partners-page'
import { listSearchShape } from '@/lib/list-search'

export const Route = createFileRoute('/_auth/manajemen/mitra')({ validateSearch: (s) => z.object({ q: listSearchShape.q, page: listSearchShape.page }).parse(s), component: PartnersPage })
