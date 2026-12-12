import { useRouter } from '@tanstack/react-router'
import type { ComponentProps } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { logout } from '@/lib/auth'

// Keluar on the pages outside the portal layout, which has its own in the account menu
export function LogoutButton(props: ComponentProps<typeof Button>) {
  const router = useRouter()
  return (
    <Button
      {...props}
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
  )
}
