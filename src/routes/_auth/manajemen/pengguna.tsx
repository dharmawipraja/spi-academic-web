import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { UsersPage } from '@/features/users/users-page'
import { listSearchShape, loose, sortParam } from '@/lib/list-search'
import { ROLE_LABELS, type Role } from '@/lib/roles'

const search = z.object({ sort: sortParam(['name', 'email', 'isActive']), dir: listSearchShape.dir, q: listSearchShape.q, page: listSearchShape.page, role: loose(z.enum(Object.keys(ROLE_LABELS) as [Role, ...Role[]])) })

export const Route = createFileRoute('/_auth/manajemen/pengguna')({ validateSearch: (s) => search.parse(s), component: UsersPage })
