import type { components } from './api/schema'

type KasirLookup = components['schemas']['KasirLookup']

// The API trims and uppercases a NIM before it compares one
export const sameNim = (a: string, b: string): boolean => a.trim().toUpperCase() === b.trim().toUpperCase()

/** The line under a NIM field once kasir answered. `locked`: the student matched kasir, so the API takes only another kasir NIM (NIM_LOCKED). */
export function kasirNimNote(r: KasirLookup | undefined, locked = false): { tone: 'muted' | 'warn'; text: string } | null {
  if (r?.status === 'found') return { tone: 'muted', text: `Ada di kasir: ${r.name}` }
  if (r?.status === 'missing')
    return {
      tone: 'warn',
      text: locked
        ? 'NIM ini belum ada di kasir, jadi tidak bisa dipakai: NIM mahasiswa ini hanya bisa diganti ke NIM lain yang ada di kasir.'
        : 'NIM ini belum ada di kasir. Mahasiswa tetap bisa disimpan, tapi data pembayarannya belum bisa ditampilkan.',
    }
  if (r?.status === 'unavailable')
    return { tone: 'muted', text: `${r.message.replace(/\.$/, '')}. ${locked ? 'NIM ini belum bisa diganti sekarang; coba lagi sebentar lagi.' : 'NIM belum dicek; mahasiswa tetap bisa disimpan.'}` }
  return null
}
