import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { KeyRoundIcon } from 'lucide-react'
import { toast } from 'sonner'
import { StatusPage } from '@/components/status-page'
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
    <StatusPage
      plate={<KeyRoundIcon className="size-12" />}
      title="Akun Anda belum punya akses"
      actions={
        <Button
          className="min-h-11 md:min-h-9"
          onClick={async () => {
            try {
              await logout()
              await router.navigate({ href: '/login' })
            } catch {
              toast.error('Gagal keluar. Coba lagi.')
            }
          }}
        >
          Keluar
        </Button>
      }
    >
      Anda sudah masuk, tapi akun ini belum diberi peran. Minta Admin Sistem menambahkan peran Anda, lalu keluar dan masuk lagi.
    </StatusPage>
  )
}
