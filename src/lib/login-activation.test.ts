import { expect, test } from 'vitest'
import { activationSummary } from './login-activation'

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
