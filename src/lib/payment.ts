export type PaymentState = 'tidak_tersedia' | 'belum_diisi' | 'lunas' | 'belum_lunas'

// The one Lunas rule: kasir has the NIM, has a Total bayar, and nothing is owed (paying more than the total counts)
export function paymentState(s: { totalFee: number | null; paidAmount: number | null; outstandingBalance: number | null }): PaymentState {
  if (s.paidAmount === null) return 'tidak_tersedia'
  if (s.totalFee === null || s.outstandingBalance === null) return 'belum_diisi'
  return s.outstandingBalance <= 0 ? 'lunas' : 'belum_lunas'
}

// Kasir's names come in capitals with stray spaces
export const titleCaseName = (name: string): string =>
  name.trim().split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')
