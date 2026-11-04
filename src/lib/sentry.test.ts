import { expect, test } from 'vitest'
import { beforeSend } from './sentry'

test('beforeSend strips request data, cookies, query strings and extra headers', () => {
  const event = beforeSend({
    extra: { a: 1 },
    exception: { values: [{ value: 'boom\nparams: secret' }] },
    request: {
      url: 'https://spi.test/login?redirect=%2Fmanajemen#x',
      data: 'x',
      cookies: { s: '1' },
      query_string: 'redirect=1',
      headers: { 'user-agent': 'ua', cookie: 'c' },
    },
  })
  expect(event.extra).toBeUndefined()
  expect(event.exception?.values?.[0]?.value).toBe('boom')
  expect(event.request).toEqual({ url: 'https://spi.test/login', headers: { 'user-agent': 'ua' } })
})
