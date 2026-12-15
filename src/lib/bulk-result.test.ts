import { describe, expect, it, test } from 'vitest'
import { outcomeOf, type Skip, selectionAfter, skipLine, summarizeBulk } from './bulk-result'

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

const words = { title: 'Mulai magang', done: (who: string) => `${who} mulai magang` }
const refusal = (id: string, message = 'Magang sebelumnya berakhir 1 Sep 2026.'): Skip => ({ id, nim: `24FBP${id}`, name: `Mhs ${id}`, reason: 'BEFORE_PREVIOUS_MAGANG', message })

test('one student: a toast that names them, or the refusal in the API’s own words (owner, 2026-11-19)', () => {
  expect(outcomeOf({ changed: 1, skipped: [] }, words, { name: 'Kadek Sari' })).toEqual({ done: 'Kadek Sari mulai magang' })
  expect(outcomeOf({ changed: 0, skipped: [refusal('1')] }, words, { name: 'Kadek Sari' })).toEqual({ refused: 'Magang sebelumnya berakhir 1 Sep 2026.' })
  expect(outcomeOf({ changed: 0, skipped: [] }, words, { name: 'Kadek Sari' })).toEqual({ nothing: true })
})

test('several students: a toast with the count and, when some were skipped, the result dialog (spec §8)', () => {
  expect(outcomeOf({ changed: 3, skipped: [] }, words)).toEqual({ done: '3 mahasiswa mulai magang' })
  expect(outcomeOf({ changed: 2, skipped: [refusal('1')] }, words)).toEqual({
    done: '2 mahasiswa mulai magang',
    result: { heading: 'Mulai magang', summary: { title: '2 berhasil · 1 dilewati', lines: ['24FBP1 · Mhs 1: Magang sebelumnya berakhir 1 Sep 2026.'] } },
  })
  // All skipped: no success toast, only the dialog
  expect(outcomeOf({ changed: 0, skipped: [refusal('1'), refusal('2')] }, words)).toMatchObject({ result: { summary: { title: '0 berhasil · 2 dilewati' } } })
  expect(outcomeOf({ changed: 0, skipped: [refusal('1')] }, words).done).toBeUndefined()
  expect(outcomeOf({ changed: 0, skipped: [] }, words)).toEqual({ nothing: true })
})

test('when kasir was read goes with the toast, the refusal and the result', () => {
  const note = 'Data kasir 14.05'
  const luluskan = { title: 'Luluskan', done: (who: string) => `${who} diluluskan` }
  expect(outcomeOf({ changed: 1, skipped: [] }, luluskan, { name: 'Kadek Sari', note })).toEqual({ done: 'Kadek Sari diluluskan · Data kasir 14.05' })
  expect(outcomeOf({ changed: 0, skipped: [refusal('1', 'Biaya kuliah belum lunas, sisa Rp 750.000.')] }, luluskan, { name: 'Kadek Sari', note })).toEqual({ refused: 'Biaya kuliah belum lunas, sisa Rp 750.000. · Data kasir 14.05' })
  expect(outcomeOf({ changed: 1, skipped: [refusal('1')] }, luluskan, { note }).result?.summary.title).toBe('1 berhasil · 1 dilewati · Data kasir 14.05')
  // No note when kasir was never read
  expect(outcomeOf({ changed: 1, skipped: [] }, luluskan, { name: 'Kadek Sari', note: '' })).toEqual({ done: 'Kadek Sari diluluskan' })
})

test('skipLine: "NIM · Nama: message" for a skipped student, the message alone when the record is gone', () => {
  expect(skipLine(skip('1', '24A1', 'Ayu', 'Sudah magang di Hotel A.'))).toBe('24A1 · Ayu: Sudah magang di Hotel A.')
  expect(skipLine(skip('2', '', '', 'Mahasiswa tidak ditemukan.'))).toBe('Mahasiswa tidak ditemukan.')
})
