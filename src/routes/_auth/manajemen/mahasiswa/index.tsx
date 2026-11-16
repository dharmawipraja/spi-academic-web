import { createFileRoute } from '@tanstack/react-router'
import { StudentsPage } from '@/features/students/students-page'
import { studentSearch } from '@/lib/student-filter'

export const Route = createFileRoute('/_auth/manajemen/mahasiswa/')({ validateSearch: (s) => studentSearch.parse(s), component: StudentsPage })
