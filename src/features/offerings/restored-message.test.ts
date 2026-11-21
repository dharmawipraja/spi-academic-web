import { expect, test } from 'vitest'
import { restoredMessage } from './restored-message'

test('the Pulihkan toast names dosen taken off, and stays short when none were', () => {
  expect(restoredMessage({ droppedLecturers: ['Bu Sari', 'Pak Andi'] })).toBe('Mata kuliah dipulihkan. Bu Sari, Pak Andi dilepas karena sudah tidak aktif; pilih dosen lain.')
  expect(restoredMessage({ droppedLecturers: [] })).toBe('Mata kuliah dipulihkan')
  expect(restoredMessage({ id: 'x' })).toBe('Mata kuliah dipulihkan')
})
