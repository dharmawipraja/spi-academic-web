import { createFileRoute } from '@tanstack/react-router'
import { CurriculumPage } from '@/features/curriculum/curriculum-page'

export const Route = createFileRoute('/_auth/manajemen/kurikulum')({ component: CurriculumPage })
