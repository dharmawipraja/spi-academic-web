import { createFileRoute } from '@tanstack/react-router'
import { KeyRoundIcon } from 'lucide-react'
import { StatusPage } from '@/components/status-page'
import { LogoutButton } from '@/components/logout-button'
import { guardOpenPage } from '@/lib/auth'

export const Route = createFileRoute('/tidak-ada-akses')({
  beforeLoad: guardOpenPage,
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
