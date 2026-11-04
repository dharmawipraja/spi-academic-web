import { expect, test } from 'vitest'
import { ApiError } from '@/lib/api/client'
import { isSessionExpired } from './auth'

test('only a 401 from an ordinary call counts as an expired session', () => {
  const e = (s: number) => new ApiError(s, 'X', 'x')
  expect(isSessionExpired(e(401), ['users'])).toBe(true)
  expect(isSessionExpired(e(401), undefined)).toBe(true)
  expect(isSessionExpired(e(403), ['users'])).toBe(false)
  expect(isSessionExpired(new Error('x'), ['users'])).toBe(false)
  expect(isSessionExpired(e(401), ['me'])).toBe(false)
  expect(isSessionExpired(e(401), ['login'])).toBe(false)
})
