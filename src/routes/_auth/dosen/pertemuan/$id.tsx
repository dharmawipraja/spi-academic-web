import { createFileRoute } from '@tanstack/react-router'
import { AttendancePage } from '@/features/attendance/attendance-page'

export const Route = createFileRoute('/_auth/dosen/pertemuan/$id')({
  component: function Page() {
    return <AttendancePage meetingId={Route.useParams().id} back={{ to: '/dosen/kelas', label: 'Kembali ke Kelas kuliah saya' }} />
  },
})
