import { createFileRoute } from '@tanstack/react-router'
import { DosenHome } from '@/features/me/dosen-home'

export const Route = createFileRoute('/_auth/dosen/')({ component: DosenHome })
