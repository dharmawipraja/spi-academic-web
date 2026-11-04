import { QueryClient, queryOptions } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'
import type { Me } from '@/lib/roles'

export const queryClient = new QueryClient()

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

export async function logout(): Promise<void> {
  unwrap(await api.POST('/api/auth/logout'))
  queryClient.setQueryData(meQueryOptions.queryKey, null)
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  unwrap(await api.POST('/api/auth/change-password', { body: { currentPassword, newPassword } }))
  queryClient.setQueryData(meQueryOptions.queryKey, (me: Me | null | undefined) => (me ? { ...me, mustChangePassword: false } : me))
}
