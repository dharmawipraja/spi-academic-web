const wita = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'medium', timeStyle: 'short' })

export const formatWita = (iso: string): string => wita.format(new Date(iso))

const witaDate = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'medium' })

export const formatTanggalWita = (iso: string): string => witaDate.format(new Date(iso))

/** A WITA calendar date (YYYY-MM-DD) as people read it */
export const formatTanggal = (date: string): string => formatTanggalWita(`${date}T00:00:00+08:00`)

export const currentYearWita = (now = new Date()): number =>
  Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Makassar', year: 'numeric' }).format(now))

/** Today as a WITA calendar date (YYYY-MM-DD); the en-CA format is ISO-shaped */
export const todayWita = (now = new Date()): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(now)

export const formatRupiah = (n: number): string => 'Rp ' + new Intl.NumberFormat('id-ID').format(n)

// Names for a toast: the first five, then how many more
export const joinNames = (names: string[]): string =>
  names.length <= 5 ? names.join(', ') : `${names.slice(0, 5).join(', ')} dan ${names.length - 5} lainnya`
