import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CoursesPage } from '@/features/courses/courses-page'
import { listSearchShape, sortParam } from '@/lib/list-search'

export const Route = createFileRoute('/_auth/manajemen/mata-kuliah')({ validateSearch: (s) => z.object({ sort: sortParam(['code', 'name', 'sks']), dir: listSearchShape.dir, q: listSearchShape.q, page: listSearchShape.page }).parse(s), component: CoursesPage })
