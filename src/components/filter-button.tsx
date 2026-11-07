import { ChevronDownIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { components } from '@/lib/api/schema'
import type { Facet } from '@/lib/list-search'

type FacetCount = components['schemas']['FacetCount']

export function FilterButton({
  facet,
  counts,
  selected,
  onToggle,
}: {
  facet: Omit<Facet, 'key'>
  counts: FacetCount[]
  selected: readonly string[]
  onToggle: (value: string) => void
}) {
  const active = selected.length > 0
  // A ticked value whose count dropped to zero (or vanished) must stay visible so it can be unticked.
  const values: FacetCount[] = [...counts, ...selected.filter((s) => !counts.some((c) => c.value === s)).map((value) => ({ value, count: 0 }))]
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

/** A list's filter buttons, then a removable chip per ticked value and "Hapus semua filter". Facet order is the chip order. */
export function FilterBar<K extends string>({
  facets,
  counts,
  selected,
  onToggle,
  onClear,
}: {
  facets: Facet<K>[]
  counts?: Record<K, FacetCount[]>
  selected: Partial<Record<K, readonly string[]>>
  onToggle: (key: K, value: string) => void
  onClear: () => void
}) {
  // An id-valued filter (a dosen) is named by the label the API sends with its counts
  const name = (f: Facet<K>, value: string) => counts?.[f.key].find((c) => c.value === value)?.label ?? f.name(value)
  const chips = facets.flatMap((f) => (selected[f.key] ?? []).map((value) => ({ f, value })))
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {facets.map((f) => (
          <FilterButton key={f.key} facet={f} counts={counts?.[f.key] ?? []} selected={selected[f.key] ?? []} onToggle={(v) => onToggle(f.key, v)} />
        ))}
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map(({ f, value }) => (
            <button
              key={`${f.key}:${value}`}
              type="button"
              aria-label={`Hapus filter ${name(f, value)}`}
              className="inline-flex items-center gap-1 rounded-full border bg-muted px-2 py-0.5 text-xs"
              onClick={() => onToggle(f.key, value)}
            >
              {name(f, value)}
              <XIcon className="size-3" />
            </button>
          ))}
          <Button variant="ghost" size="sm" onClick={onClear}>
            Hapus semua filter
          </Button>
        </div>
      )}
    </>
  )
}
