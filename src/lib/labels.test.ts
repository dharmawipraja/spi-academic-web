import { expect, test } from 'vitest'
import { MAGANG_LIST_LABELS, MAGANG_STATES, WISUDA_WORD_LABELS, WISUDA_WORD_TONES, hasTugasAkhir } from './labels'

test('the wisuda words read exactly', () => {
  expect(WISUDA_WORD_LABELS).toEqual({
    belum_bayar: 'Belum bayar',
    belum_lunas: 'Biaya kuliah belum lunas',
    terdaftar: 'Terdaftar',
    tidak_ikut: 'Tidak ikut',
    menunggu: 'Menunggu gelombang wisuda berikutnya',
    sudah_diwisuda: 'Sudah diwisuda',
    batal: 'Batal wisuda',
  })
  // every word has a tone, so none is shown without its colour
  expect(Object.keys(WISUDA_WORD_TONES).sort()).toEqual(Object.keys(WISUDA_WORD_LABELS).sort())
})

test('the magang list labels read exactly', () => {
  expect(MAGANG_LIST_LABELS).toEqual({
    belum: 'Belum magang',
    sedang: 'Sedang magang',
    menunggu_laporan: 'Menunggu laporan',
    tugas_akhir: 'Tugas akhir',
    menunggu_lunas: 'Laporan diterima',
  })
  // The Magang page's tab order: D3's Tugas akhir sits between the laporan and Laporan diterima
  expect(MAGANG_STATES).toEqual(['belum', 'sedang', 'menunggu_laporan', 'tugas_akhir', 'menunggu_lunas'])
})

test('only D3 has a tugas akhir (SPI, 2026-12-01)', () => {
  expect([hasTugasAkhir('d1'), hasTugasAkhir('d2'), hasTugasAkhir('d3')]).toEqual([false, false, true])
})

test('a magang or tugas akhir semester has no kuliah, as in the API (SPI, 2026-12-01)', async () => {
  const { LEVELS, LEVEL_SEMESTERS, SEMESTER_KINDS, semesterNote } = await import('./labels')
  expect(SEMESTER_KINDS).toEqual({
    d1: ['kuliah', 'magang'],
    d2: ['kuliah', 'kuliah', 'magang', 'magang'],
    d3: ['kuliah', 'kuliah', 'magang', 'magang', 'kuliah', 'tugas_akhir'],
  })
  for (const l of LEVELS) expect(SEMESTER_KINDS[l]).toHaveLength(LEVEL_SEMESTERS[l])
  expect(semesterNote('d1', 1)).toBeNull()
  expect(semesterNote('d2', 3)).toBe('Semester magang, tanpa mata kuliah')
  expect(semesterNote('d3', 6)).toBe('Semester tugas akhir, tanpa mata kuliah')
})
