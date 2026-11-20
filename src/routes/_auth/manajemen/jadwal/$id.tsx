import { createFileRoute } from '@tanstack/react-router'
import { OfferingPage } from '@/features/offerings/offering-page'

export const Route = createFileRoute('/_auth/manajemen/jadwal/$id')({
  component: function Page() {
    return <OfferingPage id={Route.useParams().id} />
  },
})
