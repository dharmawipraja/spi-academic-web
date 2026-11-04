const wita = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'medium', timeStyle: 'short' })

export const formatWita = (iso: string): string => wita.format(new Date(iso))
