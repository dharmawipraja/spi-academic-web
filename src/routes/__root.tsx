import * as Sentry from '@sentry/react'
import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router'
import { useEffect } from 'react'
import { BackArrow } from '@/components/back-arrow'
import { Toaster } from '@/components/ui/sonner'

function RootError({ error }: { error: unknown }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])
  return <p className="p-6">Terjadi kesalahan. Muat ulang halaman.</p>
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: () => (
    <>
      <Outlet />
      <Toaster />
    </>
  ),
  errorComponent: RootError,
  notFoundComponent: () => (
    <p className="p-6">
      Halaman tidak ditemukan. <Link to="/" className="inline-flex items-center gap-1 underline">
        <BackArrow />
        Kembali ke beranda
      </Link>
    </p>
  ),
})
