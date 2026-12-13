import { createFileRoute } from '@tanstack/react-router'
import { DataDiriPage } from '@/features/me/data-diri-page'

export const Route = createFileRoute('/_auth/mahasiswa/data-diri')({ component: DataDiriPage })
