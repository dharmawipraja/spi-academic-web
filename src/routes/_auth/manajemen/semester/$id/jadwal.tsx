import { Link, createFileRoute } from '@tanstack/react-router'

// Placeholder until the real step screen replaces it
export const Route = createFileRoute('/_auth/manajemen/semester/$id/jadwal')({
  component: function Page() {
    return (
      <p className="text-sm">
        Segera hadir.{' '}
        <Link to="/manajemen/semester/$id" params={{ id: Route.useParams().id }} className="underline underline-offset-4">
          Kembali ke daftar langkah
        </Link>
      </p>
    )
  },
})
