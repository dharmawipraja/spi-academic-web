import { expect, test } from 'vitest'
import { beforeBreadcrumb, beforeSend, beforeSendSpan, scrubRecording, scrubReplayEvent } from './sentry'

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

test('beforeSendSpan drops query strings, fragments, headers, addresses, user attributes and element text', () => {
  const span = beforeSendSpan({
    name: 'GET /api/students?q=Budi',
    attributes: {
      'http.query': 'q=Budi',
      url: '/api/students?q=Budi',
      'sentry.description': 'fetch https://spi.test/api/students?q=Budi&page=2 failed',
      'url.full': 'https://spi.test/api/students?q=Budi#x',
      'url.query': 'q=Budi',
      'url.fragment': 'x',
      'http.request.header.cookie': 'c',
      'client.address': '1.2.3.4',
      'user.id': 'u1',
      'url.template': '/_auth/manajemen/mahasiswa/$id',
      'http.response.status_code': 200,
      'browser.web_vital.inp.target': 'body > div > button.btn[aria-label="Kirim WhatsApp ke 0812"][type="button"]',
      'browser.web_vital.lcp.element': 'td.cell[title="Budi Santoso"]',
    },
  })
  expect(span.name).toBe('GET /api/students')
  expect(span.attributes).toEqual({
    url: '/api/students',
    'sentry.description': 'fetch https://spi.test/api/students failed',
    'url.full': 'https://spi.test/api/students',
    'url.template': '/_auth/manajemen/mahasiswa/$id',
    'http.response.status_code': 200,
    'browser.web_vital.inp.target': 'body > div > button.btn[type="button"]',
    'browser.web_vital.lcp.element': 'td.cell',
  })
})

test("scrubRecording strips the query string from every URL in replay's own events, at any depth", () => {
  const recording = scrubRecording({
    type: 5,
    data: {
      tag: 'performanceSpan',
      payload: { op: 'resource.fetch', description: 'https://spi.test/api/students?q=3171012345678901', data: { url: '/manajemen/mahasiswa?q=Budi#top' } },
      masked: '*** **** ?',
      message: 'Navigated to /manajemen/wisuda?q=Ayu from https://spi.test/login?redirect=%2Fx',
    },
  })
  expect(recording).toEqual({
    type: 5,
    data: {
      tag: 'performanceSpan',
      payload: { op: 'resource.fetch', description: 'https://spi.test/api/students', data: { url: '/manajemen/mahasiswa' } },
      masked: '*** **** ?',
      message: 'Navigated to /manajemen/wisuda from https://spi.test/login',
    },
  })
})

test('scrubReplayEvent strips visited URLs and request headers of replay events only', () => {
  const replay = scrubReplayEvent({
    type: 'replay_event',
    urls: ['https://spi.test/manajemen/mahasiswa?q=Budi'],
    request: { url: 'https://spi.test/x?y=1', headers: { 'user-agent': 'ua', Referer: 'https://spi.test/?q=Budi' } },
  })
  expect(replay.urls).toEqual(['https://spi.test/manajemen/mahasiswa'])
  expect(replay.request).toEqual({ url: 'https://spi.test/x', headers: { 'user-agent': 'ua' } })
  const error = { type: undefined, request: { url: 'https://spi.test/x?y=1' } }
  expect(scrubReplayEvent(error)).toEqual({ type: undefined, request: { url: 'https://spi.test/x?y=1' } })
})

test("URL queries go whole: ' ( ) and spaces in the query, URLs inside text and relative ones", () => {
  const span = beforeSendSpan({
    attributes: {
      'url.full': "https://spi.test/api/students?q=O'Brien (Budi) x",
      a: "GET /api/students?q=O'Brien(x) failed",
      b: 'load api/students?page=2&q=Budi then ?q=Ayu',
      c: 'Lanjut? Ya',
    },
  })
  expect(span.attributes).toEqual({
    'url.full': 'https://spi.test/api/students',
    a: 'GET /api/students failed',
    b: 'load api/students then ',
    c: 'Lanjut? Ya',
  })
  expect(scrubRecording({ href: "/manajemen/mahasiswa?q=O'Brien", text: "to https://spi.test/x?q=(Budi) ok" })).toEqual({
    href: '/manajemen/mahasiswa',
    text: 'to https://spi.test/x ok',
  })
})
