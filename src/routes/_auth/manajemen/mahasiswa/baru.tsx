import { createFileRoute, redirect } from '@tanstack/react-router'
import { NewStudentPage } from '@/features/students/new-student-page'
import { canEditStudents } from '@/lib/portals'
import { studentSearch } from '@/lib/student-filter'

// The list's search rides along, so the Mahasiswa back link and Batal go back to the same filters and page
export const Route = createFileRoute('/_auth/manajemen/mahasiswa/baru')({
  validateSearch: (s) => studentSearch.parse(s),
  // Pimpinan reads the list but doesn't add students: the guard lets them under /mahasiswa, so this page checks itself
  beforeLoad: ({ context }) => {
    if (!canEditStudents(context.me.roles)) throw redirect({ to: '/manajemen/mahasiswa' })
  },
  component: NewStudentPage,
})
