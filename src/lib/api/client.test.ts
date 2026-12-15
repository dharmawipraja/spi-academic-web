import createClient from 'openapi-fetch'
import { expect, test } from 'vitest'
import type { paths } from './schema'
import { ApiError, NETWORK_MESSAGE, SERVER_DOWN_MESSAGE, TOO_LARGE_MESSAGE, formData, networkError, unwrap } from './client'

type OnError = (o: { error: unknown }) => unknown
const onError = networkError.onError as unknown as OnError

test('a dropped connection becomes an ApiError in Bahasa Indonesia, a cancelled request stays as it is', () => {
  const e = onError({ error: new TypeError('Failed to fetch') })
  expect(e).toBeInstanceOf(ApiError)
  expect(e).toMatchObject({ status: 0, code: 'NETWORK_ERROR', message: NETWORK_MESSAGE })
  expect(onError({ error: new DOMException('The operation was aborted.', 'AbortError') })).toBeUndefined()
})

test('through a real client, a fetch that fails rejects with that ApiError, not the browser text', async () => {
  const client = createClient<paths>({ baseUrl: 'http://localhost', fetch: () => Promise.reject(new TypeError('Failed to fetch')) })
  client.use(networkError)
  await expect(client.GET('/api/terms', { params: { query: {} } })).rejects.toMatchObject({ name: 'ApiError', status: 0, message: NETWORK_MESSAGE })
})

// A real client, so the tests see what openapi-fetch hands unwrap (an empty failed body comes back as `error: undefined`)
const answering = (res: () => Response) => createClient<paths>({ baseUrl: 'http://localhost', fetch: () => Promise.resolve(res()) })

test('a failed answer with an empty body is an error, never a success (Caddy 502 while the API restarts, its 413)', async () => {
  const empty = (status: number) => answering(() => new Response(null, { status, headers: { 'Content-Length': '0' } }))
  await expect(empty(502).GET('/api/terms', { params: { query: {} } }).then(unwrap)).rejects.toMatchObject({ name: 'ApiError', status: 502, message: SERVER_DOWN_MESSAGE })
  await expect(empty(413).GET('/api/terms', { params: { query: {} } }).then(unwrap)).rejects.toMatchObject({ status: 413, message: TOO_LARGE_MESSAGE })
  await expect(empty(500).GET('/api/terms', { params: { query: {} } }).then(unwrap)).rejects.toMatchObject({ status: 500, code: 'UNKNOWN' })
})

test('unwrap: the API error shape keeps its code and message; an ok answer returns its data, an empty one undefined', async () => {
  const json = (status: number, body: unknown) => answering(() => Response.json(body, { status }))
  await expect(json(409, { error: { code: 'EMAIL_TAKEN', message: 'Email sudah dipakai' } }).GET('/api/terms', { params: { query: {} } }).then(unwrap)).rejects.toMatchObject({
    status: 409,
    code: 'EMAIL_TAKEN',
    message: 'Email sudah dipakai',
  })
  // details pass through as sent, so a screen can name the rows or students behind the refusal
  await expect(json(400, { error: { code: 'NILAI_TERKUNCI', message: 'Terkunci', details: { nims: ['A1', 'B2'] } } }).GET('/api/terms', { params: { query: {} } }).then(unwrap)).rejects.toMatchObject({
    code: 'NILAI_TERKUNCI',
    details: { nims: ['A1', 'B2'] },
  })
  await expect(json(200, { items: [] }).GET('/api/terms', { params: { query: {} } }).then(unwrap)).resolves.toEqual({ items: [] })
  await expect(answering(() => new Response(null, { status: 204 })).GET('/api/terms', { params: { query: {} } }).then(unwrap)).resolves.toBeUndefined()
})

// The fields a sent request carries, in order (forEach: the DOM lib here has no FormData iterators)
const fieldsOf = async (r: Request) => {
  const out: [string, FormDataEntryValue][] = []
  const fd = await r.formData()
  fd.forEach((value, key) => out.push([key, value]))
  return out
}

test('formData sends a multipart body as its fields, in order, leaving out the ones not given, with no JSON Content-Type', async () => {
  let sent: Request | undefined
  const client = createClient<paths>({ baseUrl: 'http://localhost', fetch: (r) => ((sent = r), Promise.resolve(Response.json({}))) })
  const file = new File(['laporan'], 'laporan.pdf', { type: 'application/pdf' })
  await client.POST('/api/magang/laporan', { body: { studentProfileId: 's1', file: file as unknown as string, returnedOn: undefined }, bodySerializer: formData })
  expect(sent?.headers.get('Content-Type')).toMatch(/^multipart\/form-data; boundary=/)
  const fields = await fieldsOf(sent!)
  expect(fields.map(([k]) => k)).toEqual(['studentProfileId', 'file'])
  expect(fields[0]?.[1]).toBe('s1')
  const got = fields[1]?.[1] as File
  expect([got.name, got.type, await got.text()]).toEqual(['laporan.pdf', 'application/pdf', 'laporan'])

  await client.POST('/api/magang/laporan', { body: { studentProfileId: 's1', file: file as unknown as string, returnedOn: '2026-12-01' }, bodySerializer: formData })
  expect((await fieldsOf(sent!)).map(([k]) => k)).toEqual(['studentProfileId', 'file', 'returnedOn'])
})
