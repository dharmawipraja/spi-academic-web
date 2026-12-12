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
  // Every password is saved before any email goes out, so Menunggu login says nothing about the email (SAK-56)
  const lost = 'Hasilnya tidak sampai, dan sebagian email mungkin tidak terkirim. Muat ulang halaman. Yang masih Belum aktif bisa dipilih lagi. Yang Menunggu login sudah punya kata sandi, tetapi emailnya belum tentu sampai: pakai Kirim ulang untuk yang bilang tidak menerima email.'
  expect(activationErrorMessage(new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE))).toBe(lost)
  expect(activationErrorMessage(new ApiError(504, 'UNKNOWN', SERVER_DOWN_MESSAGE))).toBe(lost)
  expect(activationErrorMessage(new ApiError(503, 'MAIL_UNREACHABLE', 'Email SPI tidak bisa dihubungi sekarang.'))).toBe('Email SPI tidak bisa dihubungi sekarang.')
})
