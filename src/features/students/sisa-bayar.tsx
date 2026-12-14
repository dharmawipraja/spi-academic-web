import type { components } from '@/lib/api/schema'
import { formatRupiah } from '@/lib/format'
import { paymentState } from '@/lib/payment'

// Sisa bayar as the table and the detail show it: the amount owed, Lunas, or why there is no figure
export function SisaBayar({ student: s }: { student: components['schemas']['StudentSummary'] }) {
  const state = paymentState(s)
  if (state === 'tidak_tersedia') return <span className="text-muted-foreground">Tidak tersedia</span>
  if (state === 'belum_diisi') return <span className="text-muted-foreground">Belum diisi</span>
  if (state === 'lunas') return <span className="text-green-700 dark:text-green-400">Lunas</span>
  if (state === 'dikonfirmasi') return <span className="text-green-700 dark:text-green-400">Lunas, dikonfirmasi keuangan</span>
  return <span className="whitespace-nowrap text-destructive tabular-nums">{formatRupiah(s.outstandingBalance ?? 0)}</span>
}
