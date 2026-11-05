import { createFileRoute } from '@tanstack/react-router'
import { KrsPage } from '@/features/me/krs-page'

export const Route = createFileRoute('/_auth/mahasiswa/krs')({ component: KrsPage })
