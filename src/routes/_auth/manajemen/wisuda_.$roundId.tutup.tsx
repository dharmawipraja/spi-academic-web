import { createFileRoute } from '@tanstack/react-router'
import { AttendancePage } from '@/features/graduation/attendance-page'

// `wisuda_` keeps this page out of the Wisuda page's layout: it replaces the page instead of rendering inside it.
export const Route = createFileRoute('/_auth/manajemen/wisuda_/$roundId/tutup')({
  component: function Page() {
    const { roundId } = Route.useParams()
    return <AttendancePage key={roundId} roundId={roundId} />
  },
})
