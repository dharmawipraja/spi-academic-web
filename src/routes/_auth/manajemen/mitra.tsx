import { createFileRoute } from '@tanstack/react-router'
import { PartnersPage } from '@/features/partners/partners-page'

export const Route = createFileRoute('/_auth/manajemen/mitra')({ component: PartnersPage })
