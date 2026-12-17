import * as Sentry from '@sentry/react'
import { expect, test, vi } from 'vitest'
import { ApiError } from './api/client'
import { beforeBreadcrumb, beforeSend, beforeSendSpan, reportPageError, reportServerError, scrubRecording, scrubReplayEvent } from './sentry'

// ESM namespaces can't be spied on, so mock the module
vi.mock('@sentry/react', async (importOriginal) => ({ ...(await importOriginal<typeof import('@sentry/react')>()), captureException: vi.fn() }))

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

test('fetch and navigation breadcrumbs lose their query strings, and a fetch one names the API request', () => {
  const fetchCrumb = { category: 'fetch', data: { method: 'GET', url: '/api/students?q=Budi&page=2', status_code: 500 } }
  const response = new Response(null, { status: 500, headers: { 'X-Request-Id': 'req-1' } })
  expect(beforeBreadcrumb(fetchCrumb, { response })?.data).toEqual({ method: 'GET', url: '/api/students', status_code: 500, request_id: 'req-1' })
  const nav = { category: 'navigation', data: { from: '/manajemen/mahasiswa?q=Budi', to: '/manajemen/mahasiswa/1' } }
  expect(beforeBreadcrumb(nav)?.data).toEqual({ from: '/manajemen/mahasiswa', to: '/manajemen/mahasiswa/1' })
})

test('an unexpected server error reaches Sentry once with its request; a refusal, a dropped connection or a known 5xx never', () => {
  const capture = vi.mocked(Sentry.captureException)
  capture.mockClear()
  const fault = new ApiError(500, 'INTERNAL_ERROR', 'Terjadi kesalahan pada server (kode 3f2a9c1b)', undefined, { requestId: '3f2a9c1b-x', endpoint: 'GET /api/students/:id' })
  reportServerError(fault)
  reportServerError(new ApiError(409, 'EMAIL_TAKEN', 'Email sudah dipakai'))
  reportServerError(new ApiError(0, 'NETWORK_ERROR', 'Tidak dapat terhubung'))
  reportServerError(new Error('not from the API'))
  // A 5xx the API answered on purpose: it logged it itself, and the message says what to do
  reportServerError(new ApiError(502, 'DRIVE_UNAVAILABLE', 'Google Drive tidak bisa dihubungi (kode 3f2a9c1b)', undefined, { requestId: '3f2a9c1b-y' }))
  expect(capture).toHaveBeenCalledOnce()
  expect(capture.mock.calls[0]?.[1]).toEqual({
    tags: { status: '500', code: 'INTERNAL_ERROR', requestId: '3f2a9c1b-x', endpoint: 'GET /api/students/:id' },
    fingerprint: ['api-error', '500', 'INTERNAL_ERROR', 'GET /api/students/:id'],
  })
  // The page's error boundary sees the same error the query cache already reported
  reportPageError(fault)
  expect(capture).toHaveBeenCalledOnce()
  reportPageError(new Error('render broke'))
  expect(capture).toHaveBeenCalledTimes(2)
})
