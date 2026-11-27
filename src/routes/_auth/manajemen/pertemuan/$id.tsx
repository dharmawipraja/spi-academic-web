import { createFileRoute } from '@tanstack/react-router'
import { AttendancePage } from '@/features/attendance/attendance-page'

export const Route = createFileRoute('/_auth/manajemen/pertemuan/$id')({
  component: function Page() {
    return <AttendancePage meetingId={Route.useParams().id} back={{ to: '/manajemen/jadwal/$id', label: 'Kembali ke kelas kuliah' }} />
  },
})
