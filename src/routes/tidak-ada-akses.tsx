import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { logout, meQueryOptions } from '@/lib/auth'
import { resolveAccess } from '@/lib/guards'

export const Route = createFileRoute('/tidak-ada-akses')({
  beforeLoad: async ({ context, location }) => {
    const r = resolveAccess(await context.queryClient.ensureQueryData(meQueryOptions), location.pathname)
    if (r) throw redirect({ href: r.redirect })
  },
  component: NoAccessPage,
})

function NoAccessPage() {
  const router = useRouter()
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-4 text-center">
      <p>Akun Anda belum memiliki peran. Hubungi Admin Sistem.</p>
      <Button
        onClick={async () => {
          try {
            await logout()
            router.history.push('/login')
          } catch {
            toast.error('Gagal keluar. Coba lagi.')
          }
        }}
      >
        Keluar
      </Button>
    </main>
  )
}
