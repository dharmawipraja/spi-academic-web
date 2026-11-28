import { createFileRoute } from '@tanstack/react-router'
import { DosenNilaiPage } from '@/features/magang/dosen-nilai-page'

export const Route = createFileRoute('/_auth/dosen/nilai')({ component: DosenNilaiPage })
