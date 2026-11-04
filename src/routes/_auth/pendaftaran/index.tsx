import { createFileRoute } from '@tanstack/react-router'
import { Dashboard } from '@/components/portal-layout'

export const Route = createFileRoute('/_auth/pendaftaran/')({ component: Dashboard })
