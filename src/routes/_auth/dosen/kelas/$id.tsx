import { createFileRoute } from '@tanstack/react-router'
import { TeachingClassPage } from '@/features/me/teaching-class-page'

export const Route = createFileRoute('/_auth/dosen/kelas/$id')({
  component: function Page() {
    return <TeachingClassPage id={Route.useParams().id} />
  },
})
