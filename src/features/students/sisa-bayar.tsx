import type { components } from '@/lib/api/schema'
import { formatRupiah } from '@/lib/format'

// Sisa bayar as the table and the detail show it: the amount owed, Lunas, or Belum diisi while no Total bayar is entered
export function SisaBayar({ student: s }: { student: components['schemas']['StudentSummary'] }) {
  if (s.totalFee === null || s.outstandingBalance === null) return <span className="text-muted-foreground">Belum diisi</span>
  if (s.outstandingBalance > 0) return <span className="text-destructive tabular-nums">{formatRupiah(s.outstandingBalance)}</span>
  return <span className="text-green-700 dark:text-green-400">Lunas</span>
}
