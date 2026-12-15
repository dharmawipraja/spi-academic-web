import { expect, test } from 'vitest'
import { restoredMessage } from './restored-message'

test('the Pulihkan toast names dosen taken off, and stays short when none were', () => {
  expect(restoredMessage({ droppedLecturers: ['Bu Sari', 'Pak Andi'] })).toBe('Kelas kuliah dipulihkan. Bu Sari, Pak Andi dilepas karena sudah tidak aktif; pilih dosen lain.')
  expect(restoredMessage({ droppedLecturers: [] })).toBe('Kelas kuliah dipulihkan')
  expect(restoredMessage({ id: 'x' })).toBe('Kelas kuliah dipulihkan')
})
