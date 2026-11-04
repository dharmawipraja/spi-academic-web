import { createFileRoute } from '@tanstack/react-router'
import { CohortsPage } from '@/features/cohorts/cohorts-page'

export const Route = createFileRoute('/_auth/manajemen/kelas')({ component: CohortsPage })
