import createClient, { type Middleware } from 'openapi-fetch'
import type { paths } from './schema'

// fetch looked up per request: createClient would keep the one there at import, before Sentry.init wraps it to trace
// each request and send the trace headers on to the API
export const api = createClient<paths>({ baseUrl: '', fetch: (request) => fetch(request) })

/**
 * The bodySerializer of an upload: the body's fields as multipart form data, in order, leaving out a field not given.
 * The body stays typed by the route; a file goes in it cast to the schema's string.
 */
export const formData = (body: Record<string, unknown>): FormData => {
  const fd = new FormData()
  for (const [key, value] of Object.entries(body)) if (value !== undefined) fd.append(key, value instanceof Blob ? value : String(value))
  return fd
}

export class ApiError extends Error {
  status: number
  code: string
  details?: unknown
  /** The API's id for the request (its X-Request-Id answer header): the key to its log lines and its Sentry trace. None when the API didn't answer */
  requestId?: string
  /** What was asked, for Sentry: the method and the path with each id as :id, never the query string */
  endpoint?: string

  constructor(status: number, code: string, message: string, details?: unknown, where: { requestId?: string; endpoint?: string } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    this.requestId = where.requestId
    this.endpoint = where.endpoint
  }
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi
/** A request as Sentry may see it: GET /api/students/:id, with no id and no query string (a search holds names and NIKs) */
export const endpointOf = (request: Request | undefined): string | undefined =>
  request ? `${request.method} ${new URL(request.url, 'http://x').pathname.replace(UUID, ':id')}` : undefined

/** The code staff read out from a server error: the first 8 characters of its request id, which the logs and Sentry can search */
export const shortCode = (requestId: string): string => requestId.slice(0, 8)

// What each answer was to, for unwrap: openapi-fetch hands it the response only
const endpoints = new WeakMap<Response, string>()
export const rememberEndpoint: Middleware = {
  onResponse: ({ request, response }) => {
    endpoints.set(response, endpointOf(request) ?? '')
  },
}

// A dropped connection reaches us as the browser's own English text ("Failed to fetch"), and every toast shows
// e.message, so it becomes ours. status 0: no answer at all. A cancelled request (React Query's abort) stays as it is.
export const NETWORK_MESSAGE = 'Tidak dapat terhubung ke server. Periksa koneksi internet, lalu coba lagi.'
export const networkError: Middleware = {
  onError: ({ error }) => (error instanceof Error && error.name === 'AbortError' ? undefined : new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE)),
}
api.use(networkError)
api.use(rememberEndpoint)

// Answers from the proxy, not the API: Caddy's 502 while the API restarts on a deploy, and its 413 above the upload limit
export const SERVER_DOWN_MESSAGE = 'Server sedang tidak bisa dihubungi. Tunggu sebentar, lalu coba lagi.'
export const TOO_LARGE_MESSAGE = 'Berkas terlalu besar. Batasnya 10 MB.'
const PROXY_MESSAGES: Record<number, string> = { 502: SERVER_DOWN_MESSAGE, 503: SERVER_DOWN_MESSAGE, 504: SERVER_DOWN_MESSAGE, 413: TOO_LARGE_MESSAGE }

export function unwrap<T>(r: {
  data?: T
  error?: { error: { code: string; message: string; details?: unknown } }
  response: Response
}): T {
  // By the status, not by `error`: openapi-fetch gives a failed answer with an empty body (Caddy's own 502) `error: undefined`
  if (r.response.ok) return r.data as T
  const where = { requestId: r.response.headers.get('x-request-id') ?? undefined, endpoint: endpoints.get(r.response) || undefined }
  // A server fault the API answered ends with its code, so whoever sees it can tell Admin Sistem which request it was
  // (docs: deploy/README.md, Debugging a failed request). A refusal (4xx) explains itself.
  const coded = (message: string) => (where.requestId && r.response.status >= 500 ? `${message} (kode ${shortCode(where.requestId)})` : message)
  // A proxy 502 page or other non-JSON body won't have the standard shape.
  const e = (r.error as { error?: { code?: unknown; message?: unknown; details?: unknown } } | null | undefined)?.error
  if (typeof e?.code === 'string' && typeof e.message === 'string') {
    throw new ApiError(r.response.status, e.code, coded(e.message), e.details, where)
  }
  throw new ApiError(r.response.status, 'UNKNOWN', coded(PROXY_MESSAGES[r.response.status] ?? 'Terjadi kesalahan. Coba lagi.'), undefined, where)
}
