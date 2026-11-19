import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CoursesPage } from '@/features/courses/courses-page'
import { listSearchShape } from '@/lib/list-search'

export const Route = createFileRoute('/_auth/manajemen/mata-kuliah')({ validateSearch: (s) => z.object({ q: listSearchShape.q, page: listSearchShape.page }).parse(s), component: CoursesPage })
