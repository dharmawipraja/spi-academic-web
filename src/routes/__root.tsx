import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet, useRouter } from '@tanstack/react-router'
import { RotateCwIcon } from 'lucide-react'
import { useEffect } from 'react'
import { BackArrow } from '@/components/back-arrow'
import { StatusPage } from '@/components/status-page'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { pageError } from '@/lib/page-error'
import { reportPageError } from '@/lib/sentry'

function RootError({ error }: { error: unknown }) {
  useEffect(() => {
    reportPageError(error)
  }, [error])
  const { title, body, code } = pageError(error)
  return (
    <StatusPage
      plate={<RotateCwIcon className="size-12" />}
      title={title}
      actions={<Button className="min-h-11 md:min-h-9" onClick={() => window.location.reload()}>Muat ulang</Button>}
    >
      {body}
      {code ? <> serta kode <span className="font-mono">{code}</span></> : null}.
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
