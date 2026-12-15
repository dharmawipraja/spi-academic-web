import { expect, test } from 'vitest'
import { MAGANG_LIST_LABELS, STUDENT_STATUSES, MAGANG_STATES, WISUDA_WORD_LABELS, WISUDA_WORD_TONES, cohortInUse, hasTugasAkhir, isAway, moveTargets } from './labels'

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

// SAK-100: the kurikulum board's move menu lists the other kuliah semesters; D1 has none, so it shows no empty submenu
test('moveTargets lists the other kuliah semesters, none for D1', () => {
  expect(moveTargets('d1', 1)).toEqual([])
  expect(moveTargets('d2', 1)).toEqual([2])
  expect(moveTargets('d3', 2)).toEqual([1, 5])
})

// SAK-102: Hapus kelas is disabled with what holds the kelas, as the API refuses it (COHORT_IN_USE)
test('cohortInUse names what holds a kelas, null when it can go', () => {
  const k = (o: Partial<{ studentCount: number; graduateCount: number; hasClasses: boolean }> = {}) => ({ studentCount: 0, graduateCount: 0, hasClasses: false, ...o })
  expect(cohortInUse(k())).toBeNull()
  expect(cohortInUse(k({ studentCount: 3 }))).toBe('Tidak bisa dihapus: kelas ini masih punya mahasiswa.')
  expect(cohortInUse(k({ graduateCount: 2, hasClasses: true }))).toBe('Tidak bisa dihapus: kelas ini masih punya lulusan dan kelas kuliah.')
  expect(cohortInUse(k({ studentCount: 1, graduateCount: 1, hasClasses: true }))).toBe('Tidak bisa dihapus: kelas ini masih punya mahasiswa, lulusan dan kelas kuliah.')
})

test('isAway: only Cuti and Keluar, the statuses saved with a reason that stop a running magang', () => {
  expect(STUDENT_STATUSES.filter(isAway)).toEqual(['cuti', 'keluar'])
})
