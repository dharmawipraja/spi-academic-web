import { createFileRoute } from '@tanstack/react-router'
import { SetupPage } from '@/features/semester-setup/setup-page'

export const Route = createFileRoute('/_auth/manajemen/semester/$id/')({
  component: function Page() {
    return <SetupPage id={Route.useParams().id} />
  },
})
