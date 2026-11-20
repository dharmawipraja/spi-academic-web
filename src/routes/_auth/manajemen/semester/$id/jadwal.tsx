import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { JadwalStep } from '@/features/semester-setup/jadwal-step'
import { loose } from '@/lib/list-search'

export const Route = createFileRoute('/_auth/manajemen/semester/$id/jadwal')({
  // kelas: the selected tab's cohort id; empty or stale means the first kelas
  validateSearch: (s) => z.object({ kelas: loose(z.string()) }).parse(s),
  component: function Page() {
    const { id } = Route.useParams()
    const navigate = Route.useNavigate()
    return <JadwalStep id={id} kelas={Route.useSearch().kelas} onKelas={(kelas) => navigate({ search: { kelas } })} />
  },
})
