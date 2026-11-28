import { expect, test } from 'vitest'
import { MAGANG_LIST_LABELS, WISUDA_WORD_LABELS, WISUDA_WORD_TONES } from './labels'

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
    menunggu_lunas: 'Laporan diterima',
  })
})
