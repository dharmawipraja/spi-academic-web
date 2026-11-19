import { expect, test } from 'vitest'
import { beforeBreadcrumb, beforeSend } from './sentry'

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

test('click and input breadcrumbs are dropped: their element text carries aria-labels with names and phone numbers', () => {
  expect(beforeBreadcrumb({ category: 'ui.click', message: 'button[aria-label="Kirim WhatsApp ke 0812"]' })).toBeNull()
  expect(beforeBreadcrumb({ category: 'ui.input', message: 'input[name="nik"]' })).toBeNull()
  const nav = { category: 'navigation', data: { from: '/a', to: '/b' } }
  expect(beforeBreadcrumb(nav)).toBe(nav)
})
