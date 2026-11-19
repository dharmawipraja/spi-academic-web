import { MutationCache, QueryCache, QueryClient, queryOptions } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { Me } from '@/lib/roles'

// A 401 from any call except `me` (maps 401 to null) and login (wrong credentials) means the session is gone.
export function isSessionExpired(error: unknown, key?: readonly unknown[]): boolean {
  return error instanceof ApiError && error.status === 401 && key?.[0] !== 'me' && key?.[0] !== 'login'
}

// A query whose screen shows its own errors says so, wholly (false) or for the errors it shows (a function that says which still toast)
type ErrorToast = boolean | ((error: unknown) => boolean)
declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: { errorToast?: ErrorToast }
  }
}

// Toast text for a failed query, or null when something else handles it (expired session, `me`, the screen itself).
export function queryErrorToast(error: unknown, key?: readonly unknown[], meta?: { errorToast?: ErrorToast }): string | null {
  if (key?.[0] === 'me' || isSessionExpired(error, key)) return null
  const want = meta?.errorToast ?? true
  if (!(typeof want === 'function' ? want(error) : want)) return null
  return error instanceof ApiError ? error.message : 'Terjadi kesalahan. Coba lagi.'
}

function onSessionExpired() {
  queryClient.clear()
  queryClient.setQueryData(['me'], null)
  // Sticky error toasts would stay on the login screen for whoever comes next
  toast.dismiss()
  // The search too, so signing in again comes back to the same filters and page
  if (location.pathname !== '/login') location.assign(`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`)
}

// Client errors (401, 403, 422) won't change on retry; only transient failures (no answer, or a server error) are worth another try
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return failureCount < 2 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500)
}

export const queryClient: QueryClient = new QueryClient({
  defaultOptions: { queries: { retry: shouldRetry } },
  queryCache: new QueryCache({
    onError: (e, q) => {
      if (isSessionExpired(e, q.queryKey)) onSessionExpired()
      const message = queryErrorToast(e, q.queryKey, q.meta)
      // One toast per message: error toasts stay until closed, and every refetch of a failing query (each window focus
      // while the server is down) would otherwise stack another
      if (message) toast.error(message, { id: `query-error:${message}` })
    },
  }),
  // Login mutations must set mutationKey: ['login'].
  mutationCache: new MutationCache({ onError: (e, _v, _c, m) => isSessionExpired(e, m.options.mutationKey) && onSessionExpired() }),
})

export const meQueryOptions = queryOptions({
  queryKey: ['me'],
  queryFn: async (): Promise<Me | null> => {
    const r = await api.GET('/api/auth/me')
    if (r.response.status === 401) return null
    return unwrap(r)
  },
  staleTime: Infinity,
})

// `me` never goes stale by itself (staleTime Infinity) and the sidebar reads it from route context, so an edit to one's own
// account refetches it and re-runs the routes' guards; a role taken away then leads home instead of to 403s
export async function refreshMe(router: { invalidate: () => Promise<unknown> }): Promise<void> {
  await queryClient.refetchQueries({ queryKey: meQueryOptions.queryKey })
  await router.invalidate()
}

export async function login(identifier: string, password: string): Promise<Me> {
  const { user } = unwrap(await api.POST('/api/auth/login', { body: { identifier, password } }))
  queryClient.setQueryData(meQueryOptions.queryKey, user)
  return user
}

// Only a 401 means the session is already gone; any other failure may leave a live session behind.
export function logoutErrorIsSafe(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401
}

export async function logout(): Promise<void> {
  try {
    unwrap(await api.POST('/api/auth/logout'))
  } catch (e) {
    if (!logoutErrorIsSafe(e)) throw e
  }
  // Drop every cached answer, and every toast still open, so the next person on this computer sees nothing of the last.
  queryClient.clear()
  queryClient.setQueryData(meQueryOptions.queryKey, null)
  toast.dismiss()
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  unwrap(await api.POST('/api/auth/change-password', { body: { currentPassword, newPassword } }))
  queryClient.setQueryData(meQueryOptions.queryKey, (me: Me | null | undefined) => (me ? { ...me, mustChangePassword: false } : me))
}
