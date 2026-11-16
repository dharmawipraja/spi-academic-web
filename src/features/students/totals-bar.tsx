import type { components } from '@/lib/api/schema'
import { formatRupiah } from '@/lib/format'
import type { StudentSearch } from '@/lib/student-filter'

type Totals = components['schemas']['StudentPage']['totals']
type Payment = NonNullable<StudentSearch['payment']>

// The tiles double as the Pembayaran filter. The API leaves that filter out of the totals, so the numbers stay put when a tile is picked.
export function TotalsBar({ totals, payment, onPayment }: { totals: Totals; payment: Payment; onPayment: (p: Payment) => void }) {
  const current = payment.length === 1 ? payment[0] : 'semua'
  const tile = (key: 'semua' | Payment[number], label: string, value: React.ReactNode, danger: boolean, extra?: React.ReactNode) => (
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
    <div className="flex flex-col gap-1.5">
      <div className="grid gap-2 sm:grid-cols-3">
        {tile(
          'semua',
          'Semua',
          <>
            {totals.lunas + totals.belumLunas + totals.belumDiisi} <span className="text-xs font-normal text-muted-foreground">mahasiswa</span>
          </>,
          false,
        )}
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
      </div>
      {/* The pager counts program entries; these count people, so the two totals can differ */}
      <p className="text-xs text-muted-foreground">Pembayaran dihitung per mahasiswa. Mahasiswa yang punya dua program dihitung sekali.</p>
    </div>
  )
}
