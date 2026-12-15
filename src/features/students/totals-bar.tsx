import { InfoIcon } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type { components } from '@/lib/api/schema'
import { formatRupiah } from '@/lib/format'
import { type StudentSearch, paymentTab } from '@/lib/student-filter'

type Totals = components['schemas']['StudentFacets']['totals']
type Payment = NonNullable<StudentSearch['payment']>

// The payment tabs over the table (SAK-62, asked for by Staf Akademik so more rows fit). They are the Pembayaran filter
// itself, so a pick in Filter lain shows here too. The API leaves that filter out of the totals, so the counts stay put
// when a tab is picked.
export function TotalsBar({ totals, payment, onPayment }: { totals: Totals; payment: Payment; onPayment: (p: Payment) => void }) {
  const current = paymentTab(payment)
  const tabs: ['semua' | Payment[number], string, number, boolean][] = [
    ['semua', 'Semua', totals.lunas + totals.belumLunas + totals.belumDiisi, false],
    ['lunas', 'Lunas', totals.lunas, false],
    ['belum', 'Belum lunas', totals.belumLunas, totals.belumLunas > 0],
    ['belum_diisi', 'Belum diisi', totals.belumDiisi, false],
  ]
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 border-b">
      {/* Toggle buttons, not ARIA tabs: they filter the one table below rather than switch between panels */}
      <div role="group" aria-label="Pembayaran" className="flex flex-wrap">
        {tabs.map(([key, label, n, danger]) => (
          <button
            key={key}
            type="button"
            aria-pressed={current === key}
            onClick={() => onPayment(key === 'semua' ? [] : [key])}
            className={`-mb-px border-b-2 px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring ${current === key ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            {label} <span className={`tabular-nums ${danger ? 'text-destructive' : ''}`}>{n}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5 py-1.5 text-sm">
        <span className="text-muted-foreground">Total sisa bayar</span>
        <span className={`font-medium tabular-nums ${totals.outstanding > 0 ? 'text-destructive' : ''}`}>{formatRupiah(totals.outstanding)}</span>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label="Cara pembayaran dihitung" className="rounded-full text-muted-foreground hover:text-foreground">
                <InfoIcon className="size-4" />
              </button>
            </TooltipTrigger>
            {/* The pager counts program entries; these count people, so the two totals can differ */}
            <TooltipContent className="max-w-64">Pembayaran dihitung per mahasiswa. Mahasiswa yang punya dua program dihitung sekali.</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </div>
  )
}
