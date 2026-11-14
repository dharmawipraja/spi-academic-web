import { MutationCache, QueryCache, QueryClient, queryOptions } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { Me } from '@/lib/roles'

// A 401 from any call except `me` (maps 401 to null) and login (wrong credentials) means the session is gone.
export function isSessionExpired(error: unknown, key?: readonly unknown[]): boolean {
  return error instanceof ApiError && error.status === 401 && key?.[0] !== 'me' && key?.[0] !== 'login'
}

// Toast text for a failed query, or null when something else handles it (expired session, `me`).
export function queryErrorToast(error: unknown, key?: readonly unknown[]): string | null {
  if (key?.[0] === 'me' || isSessionExpired(error, key)) return null
  return error instanceof ApiError ? error.message : 'Terjadi kesalahan. Coba lagi.'
}

function onSessionExpired() {
  queryClient.clear()
  queryClient.setQueryData(['me'], null)
  if (location.pathname !== '/login') location.assign(`/login?redirect=${encodeURIComponent(location.pathname)}`)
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
      const message = queryErrorToast(e, q.queryKey)
      if (message) toast.error(message)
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
  // Drop every cached answer so the next person on this computer sees nothing of the last.
  queryClient.clear()
  queryClient.setQueryData(meQueryOptions.queryKey, null)
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  unwrap(await api.POST('/api/auth/change-password', { body: { currentPassword, newPassword } }))
  queryClient.setQueryData(meQueryOptions.queryKey, (me: Me | null | undefined) => (me ? { ...me, mustChangePassword: false } : me))
}
