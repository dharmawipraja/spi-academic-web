import { createFileRoute } from '@tanstack/react-router'
import { StudentSchedulePage } from '@/features/me/student-schedule-page'

export const Route = createFileRoute('/_auth/mahasiswa/jadwal')({ component: StudentSchedulePage })
