import { createFileRoute } from '@tanstack/react-router'
import { StudentHome } from '@/features/me/student-home'

export const Route = createFileRoute('/_auth/mahasiswa/')({ component: StudentHome })
