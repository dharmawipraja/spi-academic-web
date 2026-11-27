import { createFileRoute } from '@tanstack/react-router'
import { NewStudentPage } from '@/features/students/new-student-page'
import { studentSearch } from '@/lib/student-filter'

// The list's search rides along, so the Mahasiswa back link and Batal go back to the same filters and page
export const Route = createFileRoute('/_auth/manajemen/mahasiswa/baru')({
  validateSearch: (s) => studentSearch.parse(s),
  component: NewStudentPage,
})
