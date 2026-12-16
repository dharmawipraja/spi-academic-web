import { expect, test, vi } from 'vitest'
import { ApiError, api } from '@/lib/api/client'
import type { Me } from '@/lib/roles'
import { asksWhoAmI, followWhoChanges, guardOpenPage, isSessionExpired, meQueryOptions, queryClient, recheckWho, shouldRetry, logoutErrorIsSafe, queryErrorToast, whoChanged } from './auth'

test('only a 401 from an ordinary call counts as an expired session', () => {
  const e = (s: number) => new ApiError(s, 'X', 'x')
  expect(isSessionExpired(e(401), ['users'])).toBe(true)
  expect(isSessionExpired(e(401), undefined)).toBe(true)
  expect(isSessionExpired(e(403), ['users'])).toBe(false)
  expect(isSessionExpired(new Error('x'), ['users'])).toBe(false)
  expect(isSessionExpired(e(401), ['me'])).toBe(false)
})

test('logout failures are safe to ignore only when the session is already gone', () => {
  expect(logoutErrorIsSafe(new ApiError(401, 'X', 'x'))).toBe(true)
  expect(logoutErrorIsSafe(new ApiError(500, 'X', 'x'))).toBe(false)
  expect(logoutErrorIsSafe(new Error('x'))).toBe(false)
  expect(logoutErrorIsSafe(new TypeError('Failed to fetch'))).toBe(false)
})

test('list query errors become a toast message, except session expiry and me', () => {
  expect(queryErrorToast(new ApiError(400, 'X', 'Pesan'), ['users', {}])).toBe('Pesan')
  expect(queryErrorToast(new ApiError(401, 'X', 'Pesan'), ['users', {}])).toBeNull()
  expect(queryErrorToast(new ApiError(500, 'X', 'Pesan'), ['me'])).toBeNull()
  expect(queryErrorToast(new Error('boom'), ['users'])).toBe('Terjadi kesalahan. Coba lagi.')
})

test('a query whose screen shows its own error opts out of the toast, wholly or for the errors it shows', () => {
  const conflict = new ApiError(409, 'CONFLICT', 'Bentrok')
  expect(queryErrorToast(conflict, ['x'], { errorToast: false })).toBeNull()
  const onlyOthers = { errorToast: (e: unknown) => !(e instanceof ApiError && e.status === 409) }
  expect(queryErrorToast(conflict, ['x'], onlyOthers)).toBeNull()
  expect(queryErrorToast(new ApiError(0, 'NETWORK_ERROR', 'Putus'), ['x'], onlyOthers)).toBe('Putus')
})

test('queries retry only transient failures, at most twice', () => {
  const e = (s: number) => new ApiError(s, 'X', 'x')
  expect(shouldRetry(0, e(401))).toBe(false)
  expect(shouldRetry(0, e(422))).toBe(false)
  expect(shouldRetry(0, e(500))).toBe(true)
  expect(shouldRetry(0, new TypeError('network'))).toBe(true)
  expect(shouldRetry(0, e(0))).toBe(true)
  expect(shouldRetry(1, e(500))).toBe(true)
  expect(shouldRetry(2, e(500))).toBe(false)
})

// SAK-59: a role taken away (or a password reset) during a session shows as a 403; the web asks who the user is again
test('a 403 for the role or for a password change asks who the user is again; other refusals do not', () => {
  expect(asksWhoAmI(new ApiError(403, 'FORBIDDEN', 'x'))).toBe(true)
  expect(asksWhoAmI(new ApiError(403, 'PASSWORD_CHANGE_REQUIRED', 'x'))).toBe(true)
  expect(asksWhoAmI(new ApiError(403, 'BAD_ORIGIN', 'x'))).toBe(false)
  expect(asksWhoAmI(new ApiError(401, 'FORBIDDEN', 'x'))).toBe(false)
  expect(asksWhoAmI(new Error('x'))).toBe(false)
})

const me = (roles: Me['roles'], mustChangePassword = false) => ({ id: 'u1', name: 'Staf', roles, mustChangePassword }) as unknown as Me

test('only a change in roles or in the password flag counts as a change of who the user is', () => {
  expect(whoChanged(me(['staf_akademik', 'dosen']), me(['dosen', 'staf_akademik']))).toBe(false)
  expect(whoChanged(me(['staf_akademik', 'dosen']), me(['dosen']))).toBe(true)
  expect(whoChanged(me(['dosen']), me(['dosen', 'pimpinan']))).toBe(true)
  expect(whoChanged(me(['dosen']), me(['dosen'], true))).toBe(true)
  expect(whoChanged(me(['dosen']), null)).toBe(true)
})

test('a recheck reloads who the user is once for several 403s, and re-runs the guards only when that changed', async () => {
  const invalidate = vi.fn(async () => {})
  followWhoChanges({ invalidate })
  queryClient.setQueryData(meQueryOptions.queryKey, me(['staf_akademik', 'dosen']))
  const answer = (m: Me) => ({ data: m, response: new Response(null, { status: 200 }) })
  const get = vi.spyOn(api, 'GET').mockResolvedValue(answer(me(['dosen'])) as never)
  await Promise.all([recheckWho(), recheckWho(), recheckWho()])
  expect(get).toHaveBeenCalledTimes(1)
  expect(invalidate).toHaveBeenCalledTimes(1)
  expect(queryClient.getQueryData(meQueryOptions.queryKey)).toMatchObject({ roles: ['dosen'] })
  // The same roles again: a page that keeps answering 403 doesn't loop
  await recheckWho()
  expect(get).toHaveBeenCalledTimes(2)
  expect(invalidate).toHaveBeenCalledTimes(1)
  get.mockRestore()
  queryClient.clear()
})

test('guardOpenPage sends a signed-in user from Masuk to their home, and lets a guest stay', async () => {
  const at = (me: Me | null, pathname: string) => {
    const queryClient = { ensureQueryData: async () => me } as unknown as typeof import('./auth').queryClient
    return guardOpenPage({ context: { queryClient }, location: { pathname } })
  }
  const dosen: Me = { id: '1', name: 'A', email: 'a@spi.test', roles: ['dosen'], mustChangePassword: false }
  await expect(at(dosen, '/login')).rejects.toMatchObject({ options: { href: '/dosen' } })
  await expect(at(null, '/login')).resolves.toBeUndefined()
  await expect(at(dosen, '/ganti-password')).resolves.toBeUndefined()
})
