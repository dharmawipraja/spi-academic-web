import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { PartnersPage } from '@/features/partners/partners-page'
import { listSearchShape, sortParam } from '@/lib/list-search'

export const Route = createFileRoute('/_auth/manajemen/mitra')({ validateSearch: (s) => z.object({ sort: sortParam(['name', 'type', 'startDate', 'endDate', 'activeMagang']), dir: listSearchShape.dir, q: listSearchShape.q, page: listSearchShape.page }).parse(s), component: PartnersPage })
