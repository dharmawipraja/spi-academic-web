const wita = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'medium', timeStyle: 'short' })

export const formatWita = (iso: string): string => wita.format(new Date(iso))

const witaDate = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'medium' })

export const formatTanggalWita = (iso: string): string => witaDate.format(new Date(iso))

export const currentYearWita = (now = new Date()): number =>
  Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Makassar', year: 'numeric' }).format(now))

export const formatRupiah = (n: number): string => 'Rp ' + new Intl.NumberFormat('id-ID').format(n)

export const formatAngkatan = (year: number, term: 'ganjil' | 'genap'): string =>
  `${year} ${term === 'ganjil' ? 'Ganjil' : 'Genap'}`

export const angkatanValue = (year: number, term: 'ganjil' | 'genap'): string => `${year}-${term}`
