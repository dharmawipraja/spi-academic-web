import type { Breadcrumb, Event } from '@sentry/react'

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
// student's phone number or name would reach Sentry with any error that follows; navigation and fetch ones stay.
export function beforeBreadcrumb<T extends Pick<Breadcrumb, 'category'>>(breadcrumb: T): T | null {
  return breadcrumb.category?.startsWith('ui.') ? null : breadcrumb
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
