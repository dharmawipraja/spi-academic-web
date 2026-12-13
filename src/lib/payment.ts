import { formatWita } from './format'

export type PaymentState = 'tidak_tersedia' | 'belum_diisi' | 'lunas' | 'belum_lunas' | 'dikonfirmasi'

// The one Lunas rule: kasir has the NIM, has a Total bayar, and nothing is owed (paying more than the total counts). While
// kasir has no Total bayar, Staf Akademik's tick Lunas, dikonfirmasi keuangan on the entry makes it lunas: dikonfirmasi
// (owner 2026-12-13, SAK-111; the API's tuitionLunas)
export function paymentState(s: { totalFee: number | null; paidAmount: number | null; outstandingBalance: number | null; lunasConfirmedAt?: string | null }): PaymentState {
  if (s.totalFee === null && s.lunasConfirmedAt) return 'dikonfirmasi'
  if (s.paidAmount === null) return 'tidak_tersedia'
  if (s.totalFee === null || s.outstandingBalance === null) return 'belum_diisi'
  return s.outstandingBalance <= 0 ? 'lunas' : 'belum_lunas'
}

/** Lunas by kasir's figures or by the tick */
export const isLunas = (state: PaymentState): boolean => state === 'lunas' || state === 'dikonfirmasi'

// Kasir's names come in capitals with stray spaces
export const titleCaseName = (name: string): string =>
  name.trim().split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')

type KasirSkip = 'ambiguous' | 'negative' | 'kept'
const SKIP_REASON: Record<KasirSkip, string> = {
  ambiguous: 'NIM ini tercatat lebih dari sekali di kasir, jadi angkanya belum bisa dipakai',
  negative: 'kasir mencatat angka minus untuk NIM ini, jadi angkanya tidak dipakai sampai kasir membetulkannya',
  kept: 'kasir tidak mengirim NIM ini pada sinkron terakhir',
}
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/**
 * The payment card's line under the figures: the sync time, or, for a student the last sync left alone (kasirSkipped,
 * SAK-52), that these are the last good copy and why. With no figures at all, why none show.
 */
export function kasirNote(s: { totalFee: number | null; paidAmount: number | null; outstandingBalance: number | null; kasirSyncedAt: string | null; kasirSkipped?: KasirSkip | null; lunasConfirmedAt?: string | null }): string {
  const skip = s.kasirSkipped ?? null
  // Kasir's own figures, not the tick: a ticked entry with none still has none
  if (s.paidAmount === null) {
    if (skip && skip !== 'kept') return capital(SKIP_REASON[skip])
    return s.kasirSyncedAt ? 'NIM ini tidak ditemukan di kasir' : 'Kasir belum tersambung'
  }
  if (!s.kasirSyncedAt) return 'Kasir belum tersambung; angka ini salinan terakhir'
  return skip ? `Salinan terakhir: ${SKIP_REASON[skip]}` : `Data dari kasir per ${formatWita(s.kasirSyncedAt)}`
}

/**
 * The line under the tick Lunas, dikonfirmasi keuangan on the Pembayaran card (SAK-111): who ticked it and when; how to use
 * it while kasir has no Total bayar; or, once kasir has one, that the tick no longer counts. Null when there is nothing to say.
 */
export function lunasTickNote(s: { totalFee: number | null; lunasConfirmedAt: string | null; lunasConfirmedBy: string | null }): string | null {
  if (s.totalFee !== null) return s.lunasConfirmedAt ? 'Kasir sudah mencatat Total bayar, jadi centang ini tidak dipakai lagi.' : null
  if (s.lunasConfirmedAt) return `Dicentang ${s.lunasConfirmedBy ?? 'Staf Akademik'}, ${formatWita(s.lunasConfirmedAt)}`
  return 'Centang setelah keuangan mengonfirmasi biaya kuliah program ini lunas. Berlaku sampai kasir mencatat Total bayar.'
}
