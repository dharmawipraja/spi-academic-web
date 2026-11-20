import { createFileRoute } from '@tanstack/react-router'
import { KelasStep } from '@/features/semester-setup/kelas-step'

export const Route = createFileRoute('/_auth/manajemen/semester/$id/kelas')({
  component: function Page() {
    return <KelasStep id={Route.useParams().id} />
  },
})
