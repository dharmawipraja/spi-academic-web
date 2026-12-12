import { createFileRoute, redirect } from '@tanstack/react-router'
import { KeyRoundIcon } from 'lucide-react'
import { StatusPage } from '@/components/status-page'
import { LogoutButton } from '@/components/logout-button'
import { meQueryOptions } from '@/lib/auth'
import { resolveAccess } from '@/lib/guards'

export const Route = createFileRoute('/tidak-ada-akses')({
  beforeLoad: async ({ context, location }) => {
    const r = resolveAccess(await context.queryClient.ensureQueryData(meQueryOptions), location.pathname)
    if (r) throw redirect({ href: r.redirect })
  },
  component: NoAccessPage,
})

function NoAccessPage() {
  return (
    <StatusPage
      plate={<KeyRoundIcon className="size-12" />}
      title="Akun Anda belum punya akses"
      actions={
        <LogoutButton className="min-h-11 md:min-h-9" />
      }
    >
      Anda sudah masuk, tapi akun ini belum diberi peran. Minta Admin Sistem menambahkan peran Anda, lalu keluar dan masuk lagi.
    </StatusPage>
  )
}
