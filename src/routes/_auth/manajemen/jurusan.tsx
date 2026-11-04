import { createFileRoute } from '@tanstack/react-router'
import { JurusanPage } from '@/features/jurusan/jurusan-page'

export const Route = createFileRoute('/_auth/manajemen/jurusan')({ component: JurusanPage })
