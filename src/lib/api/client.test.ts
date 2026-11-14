import createClient from 'openapi-fetch'
import { expect, test } from 'vitest'
import type { paths } from './schema'
import { ApiError, NETWORK_MESSAGE, networkError } from './client'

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
