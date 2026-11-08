import type { components } from '@/lib/api/schema'
import { formatRupiah } from '@/lib/format'
import type { StudentSearch } from '@/lib/student-filter'

type Totals = components['schemas']['StudentPage']['totals']
type Payment = NonNullable<StudentSearch['payment']>

// The tiles double as the Pembayaran filter. The API leaves that filter out of the totals, so the numbers stay put when a tile is picked.
export function TotalsBar({ totals, payment, onPayment }: { totals: Totals; payment: Payment; onPayment: (p: Payment) => void }) {
  const current = payment.length === 1 ? payment[0] : 'semua'
  const tile = (key: 'semua' | Payment[number], label: string, value: number, danger: boolean, extra?: React.ReactNode) => (
    <button
      type="button"
      aria-pressed={current === key}
      onClick={() => onPayment(key === 'semua' ? [] : [key])}
      className={`flex flex-col rounded-md border px-4 py-3 text-left transition-colors hover:bg-muted/50 ${current === key ? 'border-primary' : ''}`}
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-lg font-semibold tabular-nums ${danger ? 'text-destructive' : ''}`}>{value}</span>
      {extra}
    </button>
  )
  return (
    <div className="grid gap-2 sm:grid-cols-4">
      {tile('semua', 'Mahasiswa', totals.lunas + totals.belumLunas + totals.belumDiisi, false)}
      {tile('lunas', 'Lunas', totals.lunas, false)}
      {tile(
        'belum',
        'Belum lunas',
        totals.belumLunas,
        totals.belumLunas > 0,
        <span className={`text-xs tabular-nums ${totals.outstanding > 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
          Total sisa bayar {formatRupiah(totals.outstanding)}
        </span>,
      )}
      {tile('belum_diisi', 'Belum diisi', totals.belumDiisi, false)}
    </div>
  )
}
