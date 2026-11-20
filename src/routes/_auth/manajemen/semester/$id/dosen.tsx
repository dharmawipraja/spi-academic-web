import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { DosenStep } from '@/features/semester-setup/dosen-step'
import { loose } from '@/lib/list-search'

export const Route = createFileRoute('/_auth/manajemen/semester/$id/dosen')({
  validateSearch: (s) => z.object({ kosong: loose(z.literal('1')) }).parse(s),
  component: function Page() {
    const { id } = Route.useParams()
    const navigate = Route.useNavigate()
    return <DosenStep id={id} kosong={Route.useSearch().kosong === '1'} onKosong={(on) => navigate({ search: { kosong: on ? '1' : undefined } })} />
  },
})
