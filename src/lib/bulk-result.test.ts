import { describe, expect, it } from 'vitest'
import { selectionAfter, summarizeBulk } from './bulk-result'

const skip = (id: string, nim: string, name: string, message: string) => ({ id, nim, name, reason: 'X', message })
const two = [skip('a', '24A1', 'Ayu', 'Sudah magang di Hotel A.'), skip('b', '24B2', 'Budi', 'Catat Kembali dulu.')]

describe('bulk results', () => {
  it('summarizeBulk titles "8 berhasil · 2 dilewati" and lists NIM · Nama: message', () => {
    expect(summarizeBulk({ changed: 8, skipped: two })).toEqual({
      title: '8 berhasil · 2 dilewati',
      lines: ['24A1 · Ayu: Sudah magang di Hotel A.', '24B2 · Budi: Catat Kembali dulu.'],
    })
  })

  it('titles only the successes when nothing was skipped', () => {
    expect(summarizeBulk({ changed: 3, skipped: [] })).toEqual({ title: '3 berhasil', lines: [] })
  })

  it('a skip with no NIM and name shows only its message', () => {
    expect(summarizeBulk({ changed: 0, skipped: [skip('x', '', '', 'Data wisudanya tidak ditemukan. Muat ulang halaman, lalu coba lagi.')] }).lines).toEqual(['Data wisudanya tidak ditemukan. Muat ulang halaman, lalu coba lagi.'])
  })

  it('selectionAfter keeps only the skipped', () => {
    expect(selectionAfter({ skipped: two })).toEqual(['a', 'b'])
    expect(selectionAfter({ skipped: [] })).toEqual([])
  })
})
