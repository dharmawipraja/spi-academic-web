import { createFileRoute } from '@tanstack/react-router'
import { DosenSchedulePage } from '@/features/me/dosen-schedule-page'

export const Route = createFileRoute('/_auth/dosen/jadwal')({ component: DosenSchedulePage })
