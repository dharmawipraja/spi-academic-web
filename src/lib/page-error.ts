import { ApiError, shortCode } from '@/lib/api/client'

/** What the root error page says: `body` without its full stop, which the page puts after `code`, a server error's request code that Admin Sistem can look up */
export type PageError = { title: string; body: string; code?: string }

/**
 * The root error page's text for what stopped the page loading. A busy server, the API restarting and a dropped
 * connection pass on their own, so they ask the user to wait and reload; only the rest sends them to Admin Sistem.
 */
export function pageError(error: unknown): PageError {
  if (error instanceof ApiError) {
    if (error.code === 'SERVER_BUSY') {
      return { title: 'Server sedang sibuk', body: 'Tunggu beberapa detik, lalu muat ulang halaman' }
    }
    // The proxy's own answer, with no API body (unwrap's UNKNOWN): Caddy's 502 while the API restarts on a deploy
    if (error.code === 'UNKNOWN' && [502, 503, 504].includes(error.status)) {
      return { title: 'Server sedang tidak bisa dihubungi', body: 'Tunggu sebentar, lalu muat ulang halaman' }
    }
    if (error.status === 0) return { title: 'Tidak dapat terhubung ke server', body: 'Periksa koneksi internet, lalu muat ulang halaman' }
  }
  const generic = { title: 'Halaman ini gagal dimuat', body: 'Muat ulang halaman. Bila masih gagal, hubungi Admin Sistem dan sebutkan halaman yang Anda buka' }
  // A server error's code, which Admin Sistem can look up (deploy/README.md in academic-api, Debugging a failed request)
  return error instanceof ApiError && error.status >= 500 && error.requestId ? { ...generic, code: shortCode(error.requestId) } : generic
}
