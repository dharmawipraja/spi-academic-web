import { ChevronDownIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { components } from '@/lib/api/schema'

// One list filter: its button label and how to name each option value
type Facet = { label: string; name: (value: string) => string }

export function FilterButton({
  facet,
  counts,
  selected,
  onToggle,
}: {
  facet: Facet
  counts: components['schemas']['FacetCount'][]
  selected: string[]
  onToggle: (value: string) => void
}) {
  const active = selected.length > 0
  // A ticked value whose count dropped to zero (or vanished) must stay visible so it can be unticked.
  const values: components['schemas']['FacetCount'][] = [...counts, ...selected.filter((s) => !counts.some((c) => c.value === s)).map((value) => ({ value, count: 0 }))]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={active ? 'secondary' : 'outline'} size="sm" className={active ? 'border-primary text-primary' : undefined}>
          {facet.label}
          {active && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{selected.length}</span>}
          <ChevronDownIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 min-w-56 overflow-y-auto">
        {values.length === 0 && <p className="px-2 py-1.5 text-sm text-muted-foreground">Belum ada data</p>}
        {values.map(({ value, count, label }) => {
          const checked = selected.includes(value)
          return (
            <DropdownMenuCheckboxItem
              key={value}
              checked={checked}
              onCheckedChange={() => onToggle(value)}
              onSelect={(e) => e.preventDefault()}
              className={count === 0 && !checked ? 'text-muted-foreground' : undefined}
            >
              {label ?? facet.name(value)}
              <span className="ml-auto pl-4 text-xs tabular-nums text-muted-foreground">{count}</span>
            </DropdownMenuCheckboxItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
