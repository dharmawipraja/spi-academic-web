import { expect, test } from 'vitest'
import { ApiError } from '@/lib/api/client'
import { isSessionExpired, shouldRetry, logoutErrorIsSafe, queryErrorToast } from './auth'

test('only a 401 from an ordinary call counts as an expired session', () => {
  const e = (s: number) => new ApiError(s, 'X', 'x')
  expect(isSessionExpired(e(401), ['users'])).toBe(true)
  expect(isSessionExpired(e(401), undefined)).toBe(true)
  expect(isSessionExpired(e(403), ['users'])).toBe(false)
  expect(isSessionExpired(new Error('x'), ['users'])).toBe(false)
  expect(isSessionExpired(e(401), ['me'])).toBe(false)
  expect(isSessionExpired(e(401), ['login'])).toBe(false)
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
