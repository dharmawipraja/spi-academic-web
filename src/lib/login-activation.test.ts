import { expect, test } from 'vitest'
import { ApiError, NETWORK_MESSAGE, SERVER_DOWN_MESSAGE } from '@/lib/api/client'
import { activationErrorMessage, activationSummary } from './login-activation'

const skip = (id: string, nim: string, reason: string, message: string) => ({ id, nim, name: nim, reason, message })

test('activationSummary counts the sent ones as berhasil and lists the failed emails before the skips', () => {
  const r = {
    sent: 3,
    sentIds: ['a', 'b', 'c'],
    failed: [skip('f', '31F', 'SEND_FAILED', 'Email tidak terkirim.')],
    skipped: [skip('s', '31S', 'NO_EMAIL', 'Belum ada email.')],
  }
  expect(activationSummary(r)).toEqual({
    summary: { title: '3 berhasil · 2 dilewati', lines: ['31F · 31F: Email tidak terkirim.', '31S · 31S: Belum ada email.'] },
    pick: ['f', 's'],
  })
})

test('a run that loses its answer says some emails may have gone and how to carry on; an API refusal keeps its own words', () => {
  const lost = 'Hasilnya tidak sampai, padahal sebagian email mungkin sudah terkirim. Muat ulang halaman: yang Menunggu login sudah dikirimi, yang masih Belum aktif bisa dipilih lagi tanpa Kirim ulang.'
  expect(activationErrorMessage(new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE))).toBe(lost)
  expect(activationErrorMessage(new ApiError(504, 'UNKNOWN', SERVER_DOWN_MESSAGE))).toBe(lost)
  expect(activationErrorMessage(new ApiError(503, 'MAIL_UNREACHABLE', 'Email SPI tidak bisa dihubungi sekarang.'))).toBe('Email SPI tidak bisa dihubungi sekarang.')
})
