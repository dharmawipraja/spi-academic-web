import { createFileRoute } from '@tanstack/react-router'
import { StudentPage } from '@/features/students/student-page'
import { studentSearch } from '@/lib/student-filter'

// The list's search rides along, so the Mahasiswa back link goes back to the same filters and page
export const Route = createFileRoute('/_auth/manajemen/mahasiswa/$id')({
  validateSearch: (s) => studentSearch.parse(s),
  component: function Page() {
    const { id } = Route.useParams()
    // Keyed by id: the router keeps the component when only $id changes, and an open dialog must not carry over to another program
    return <StudentPage key={id} id={id} />
  },
})
