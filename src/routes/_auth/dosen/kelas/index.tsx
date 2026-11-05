import { createFileRoute } from '@tanstack/react-router'
import { TeachingPage } from '@/features/me/teaching-page'

export const Route = createFileRoute('/_auth/dosen/kelas/')({ component: TeachingPage })
