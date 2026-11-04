import createClient from 'openapi-fetch'
import type { paths } from './schema'

export const api = createClient<paths>({ baseUrl: '' })

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export function unwrap<T>(r: {
  data?: T
  error?: { error: { code: string; message: string } }
  response: Response
}): T {
  if (r.error === undefined) return r.data as T
  // A proxy 502 page or other non-JSON body won't have the standard shape.
  const e = (r.error as { error?: { code?: unknown; message?: unknown } } | null)?.error
  if (typeof e?.code === 'string' && typeof e.message === 'string') {
    throw new ApiError(r.response.status, e.code, e.message)
  }
  throw new ApiError(r.response.status, 'UNKNOWN', 'Terjadi kesalahan. Coba lagi.')
}
