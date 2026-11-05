import type { components } from '@/lib/api/schema'
import { formatRupiah } from '@/lib/format'

type Totals = components['schemas']['StudentPage']['totals']

const Stat = ({ label, value, danger }: { label: string; value: string | number; danger?: boolean }) => (
  <div className="flex flex-col">
    <span className="text-xs text-muted-foreground">{label}</span>
    <span className={`text-lg font-semibold tabular-nums ${danger ? 'text-destructive' : ''}`}>{value}</span>
  </div>
)

export function TotalsBar({ total, totals }: { total: number; totals: Totals }) {
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-2 rounded-md border px-4 py-3">
      <Stat label="Mahasiswa" value={total} />
      <Stat label="Lunas" value={totals.lunas} />
      <Stat label="Belum lunas" value={totals.belumLunas} danger={totals.belumLunas > 0} />
      <Stat label="Total sisa tagihan" value={formatRupiah(totals.outstanding)} danger={totals.outstanding > 0} />
    </div>
  )
}
