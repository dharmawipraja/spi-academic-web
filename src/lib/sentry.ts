import * as Sentry from '@sentry/react'
import type { Breadcrumb, BreadcrumbHint, Event } from '@sentry/react'
import { ApiError } from './api/client'

// Same stripping as the API's scrubEvent, plus the query string and fragment of the page URL.
export function beforeSend<T extends Pick<Event, 'request' | 'extra' | 'exception'>>(event: T): T {
  delete event.extra
  for (const ex of event.exception?.values ?? []) {
    if (ex.value) ex.value = ex.value.split('\nparams:')[0]
  }
  if (event.request) {
    delete event.request.data
    delete event.request.cookies
    delete event.request.query_string
    if (event.request.url) event.request.url = event.request.url.split(/[?#]/)[0]
    const ua = event.request.headers?.['user-agent']
    event.request.headers = ua === undefined ? {} : { 'user-agent': ua }
  }
  return event
}

// Click and input breadcrumbs describe the element, aria-label included ("Kirim WhatsApp ke 0812…", "Pilih <name>"), so a
// student's phone number or name would reach Sentry with any error that follows; navigation and fetch ones stay, without
// their query strings (a list search holds names and NIKs). A fetch one also names the API's request id, so an error
// in the browser leads to the log lines and trace of each request before it.
export function beforeBreadcrumb<T extends Pick<Breadcrumb, 'category' | 'data'>>(breadcrumb: T, hint?: BreadcrumbHint): T | null {
  if (breadcrumb.category?.startsWith('ui.')) return null
  const data = breadcrumb.data
  if (data) for (const key of ['url', 'from', 'to']) if (typeof data[key] === 'string') data[key] = stripQuery(data[key])
  const response: unknown = hint?.response
  const requestId = response instanceof Response ? response.headers.get('x-request-id') : null
  if (breadcrumb.category === 'fetch' && requestId) breadcrumb.data = { ...data, request_id: requestId }
  return breadcrumb
}

/**
 * An unexpected server fault (the API's 500, or a proxy answer with no API body, such as Caddy's 502 while the API is
 * down) reaches Sentry from the browser too: its issue then has the session replay and the steps before it, and joins
 * the API's trace of the same request, whose requestId it carries. Not sent: a refusal (4xx), which explains itself; a
 * dropped connection (status 0), which is the user's network; and a 5xx the API answered on purpose (Google Drive or
 * Gmail out of reach, Drive full), which the API logs itself and whose message says what to do.
 * Grouped by status, code and endpoint, since each message ends with its own request code.
 */
const UNEXPECTED = new Set(['INTERNAL_ERROR', 'UNKNOWN'])
const reported = new WeakSet<object>()
export function reportServerError(e: unknown): void {
  if (!(e instanceof ApiError) || e.status < 500 || !UNEXPECTED.has(e.code) || reported.has(e)) return
  reported.add(e)
  Sentry.captureException(e, {
    tags: { status: String(e.status), code: e.code, ...(e.requestId ? { requestId: e.requestId } : {}), ...(e.endpoint ? { endpoint: e.endpoint } : {}) },
    fingerprint: ['api-error', String(e.status), e.code, e.endpoint ?? 'unknown'],
  })
}

const stripQuery = (url: string) => url.replace(/[?#].*$/s, '')
// A string that is a URL loses everything from its first ? or #. In other text ("GET /api/x?q=Budi failed") each URL
// loses its query up to the next space, since encodeURIComponent leaves ' ( ) unescaped (?q=O'Brien), and a bare or
// relative query (api/x?q=Budi, ?page=2&q=Budi) goes too.
const URL_IN_TEXT = /((?:https?:\/\/|\/)[^\s?#]*)[?#]\S*/g
const QUERY_IN_TEXT = /\?[^\s?#]*=\S*/g
const stripUrlQueries = (text: string) =>
  /^(https?:\/\/|\/)/.test(text) ? stripQuery(text) : text.replace(URL_IN_TEXT, '$1').replace(QUERY_IN_TEXT, '')

// dataCollection already drops query strings from url.full; this is the backstop, as the API's scrubSpan, and drops the
// fragment and any header or address a span may carry. A Web Vital names its element as a selector with the aria-label,
// title and alt in it (browser.web_vital.lcp.element, inp.target, cls.source.N), the same text beforeBreadcrumb drops.
const SPAN_DROP = [/^http\.(request|response)\.header\./, /^(client|network\.peer)\.address$/, /^(url|http)\.(query|fragment)$/, /^user\./]
const SELECTOR_TEXT = /\[(aria-label|title|alt)="[^"]*"\]/g
export function beforeSendSpan<T extends { name?: string; attributes?: Record<string, unknown> }>(span: T): T {
  if (span.name) span.name = stripUrlQueries(span.name)
  const attributes = span.attributes ?? {}
  for (const [key, value] of Object.entries(attributes)) {
    if (SPAN_DROP.some((re) => re.test(key))) delete attributes[key]
    else if (typeof value !== 'string') continue
    else if (key.startsWith('browser.web_vital.')) attributes[key] = stripUrlQueries(value.replace(SELECTOR_TEXT, ''))
    else attributes[key] = stripUrlQueries(value)
  }
  return span
}

// Replay doesn't apply dataCollection, and a list page's search (?q=) can hold a student's name or NIK. This hook only
// gets replay's own events (each request, navigation, click), not the page snapshots (lib/sentry-replay.ts).
export function scrubRecording<T>(value: T): T {
  if (typeof value === 'string') return stripUrlQueries(value) as T
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    for (const key of Object.keys(obj)) obj[key] = scrubRecording(obj[key])
  }
  return value
}

// beforeSend never sees a replay event, which lists every URL the session visited and the request headers.
export function scrubReplayEvent<T extends Pick<Event, 'type' | 'request' | 'extra' | 'exception'> & { urls?: string[] }>(event: T): T {
  if (event.type !== 'replay_event') return event
  if (event.urls) event.urls = event.urls.map(stripQuery)
  return beforeSend(event)
}

/** A page that failed to load (the root error boundary): reported unless reportServerError already sent the same error */
export function reportPageError(e: unknown): void {
  if (e instanceof ApiError && e.status >= 500) reportServerError(e)
  else Sentry.captureException(e)
}
