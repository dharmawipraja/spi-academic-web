import { createFileRoute } from '@tanstack/react-router'
import { TermsPage } from '@/features/terms/terms-page'

export const Route = createFileRoute('/_auth/manajemen/semester')({ component: TermsPage })
