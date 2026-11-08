import { createFileRoute } from '@tanstack/react-router'
import { SupervisedPage } from '@/features/magang/supervised-page'

export const Route = createFileRoute('/_auth/dosen/magang')({ component: SupervisedPage })
