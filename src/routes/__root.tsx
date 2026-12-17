import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet, useRouter } from '@tanstack/react-router'
import { RotateCwIcon } from 'lucide-react'
import { useEffect } from 'react'
import { BackArrow } from '@/components/back-arrow'
import { StatusPage } from '@/components/status-page'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { ApiError, shortCode } from '@/lib/api/client'
import { reportPageError } from '@/lib/sentry'

function RootError({ error }: { error: unknown }) {
  useEffect(() => {
    reportPageError(error)
  }, [error])
  // A server error's code, which Admin Sistem can look up (deploy/README.md in academic-api, Debugging a failed request)
  const requestId = error instanceof ApiError && error.status >= 500 ? error.requestId : undefined
  return (
    <StatusPage
      plate={<RotateCwIcon className="size-12" />}
      title="Halaman ini gagal dimuat"
      actions={<Button className="min-h-11 md:min-h-9" onClick={() => window.location.reload()}>Muat ulang</Button>}
    >
      Muat ulang halaman. Bila masih gagal, hubungi Admin Sistem dan sebutkan halaman yang Anda buka
      {requestId ? <> serta kode <span className="font-mono">{shortCode(requestId)}</span></> : null}.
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
