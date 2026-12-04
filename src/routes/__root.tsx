import * as Sentry from '@sentry/react'
import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet, useRouter } from '@tanstack/react-router'
import { RotateCwIcon } from 'lucide-react'
import { useEffect } from 'react'
import { BackArrow } from '@/components/back-arrow'
import { StatusPage } from '@/components/status-page'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'

function RootError({ error }: { error: unknown }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])
  return (
    <StatusPage
      plate={<RotateCwIcon className="size-12" />}
      title="Halaman ini gagal dimuat"
      actions={<Button className="min-h-11 md:min-h-9" onClick={() => window.location.reload()}>Muat ulang</Button>}
    >
      Muat ulang halaman. Bila masih gagal, hubungi Admin Sistem dan sebutkan halaman yang Anda buka.
    </StatusPage>
  )
}

function NotFoundPage() {
  const router = useRouter()
  return (
    <StatusPage
      plate="404"
      title="Halaman tidak ditemukan"
      actions={
        <>
          <Button asChild className="min-h-11 md:min-h-9">
            <Link to="/">Ke beranda</Link>
          </Button>
          <Button variant="outline" className="min-h-11 md:min-h-9" onClick={() => router.history.back()}>
            <BackArrow />
            Kembali
          </Button>
        </>
      }
    >
      Alamat ini tidak ada di SPI Portal. Mungkin tautannya salah ketik, atau halamannya sudah pindah.
    </StatusPage>
  )
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => (
    <>
      <Outlet />
      <Toaster />
    </>
  ),
  errorComponent: RootError,
  notFoundComponent: NotFoundPage,
})
