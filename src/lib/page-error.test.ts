import { expect, test } from 'vitest'
import { ApiError } from '@/lib/api/client'
import { pageError } from './page-error'

const answered = (status: number, code: string) => new ApiError(status, code, 'x', undefined, { requestId: 'abcdef1234567890' })

test('a busy server asks the user to wait and reload, with no Admin Sistem and no code', () => {
  expect(pageError(answered(503, 'SERVER_BUSY'))).toEqual({
    title: 'Server sedang sibuk',
    body: 'Tunggu beberapa detik, lalu muat ulang halaman',
  })
})

test("the proxy's own 502, 503 or 504 (the API restarting) asks the user to wait and reload", () => {
  for (const status of [502, 503, 504]) {
    expect(pageError(new ApiError(status, 'UNKNOWN', 'x'))).toEqual({
      title: 'Server sedang tidak bisa dihubungi',
      body: 'Tunggu sebentar, lalu muat ulang halaman',
    })
  }
})

test('no answer at all asks the user to check their connection and reload', () => {
  expect(pageError(new ApiError(0, 'NETWORK_ERROR', 'x'))).toEqual({
    title: 'Tidak dapat terhubung ke server',
    body: 'Periksa koneksi internet, lalu muat ulang halaman',
  })
})

test('any other failure sends the user to Admin Sistem, with the code of a server error the API answered', () => {
  const generic = { title: 'Halaman ini gagal dimuat', body: 'Muat ulang halaman. Bila masih gagal, hubungi Admin Sistem dan sebutkan halaman yang Anda buka' }
  expect(pageError(answered(500, 'INTERNAL_ERROR'))).toEqual({ ...generic, code: 'abcdef12' })
  expect(pageError(answered(503, 'DRIVE_UNAVAILABLE'))).toEqual({ ...generic, code: 'abcdef12' })
  expect(pageError(answered(403, 'FORBIDDEN'))).toEqual(generic)
  expect(pageError(new TypeError('boom'))).toEqual(generic)
})
