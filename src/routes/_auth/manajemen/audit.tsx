import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { AuditPage } from '@/features/audit/audit-page'
import { listSearchShape, loose, sortParam } from '@/lib/list-search'

const day = loose(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
const search = z.object({ sort: sortParam(['createdAt', 'actor', 'entity']), dir: listSearchShape.dir, page: listSearchShape.page, action: loose(z.string()), from: day, to: day })

export const Route = createFileRoute('/_auth/manajemen/audit')({ validateSearch: (s) => search.parse(s), component: AuditPage })
