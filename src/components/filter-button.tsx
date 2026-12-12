import { ChevronDownIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { components } from '@/lib/api/schema'
import type { Facet } from '@/lib/list-search'

type FacetCount = components['schemas']['FacetCount']

// A facet's values as ticks with their counts. The menu stays open while ticking, so several can be picked.
function FacetItems({ facet, counts, selected, onToggle }: { facet: Omit<Facet, 'key'>; counts: FacetCount[]; selected: readonly string[]; onToggle: (value: string) => void }) {
  // A ticked value whose count dropped to zero (or vanished) must stay visible so it can be unticked.
  const values: FacetCount[] = [...counts, ...selected.filter((s) => !counts.some((c) => c.value === s)).map((value) => ({ value, count: 0 }))]
  return (
    <>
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
    </>
  )
}

const Badge = ({ n }: { n: number }) => (
  <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
    <span className="sr-only">, </span>
    {n}
    <span className="sr-only"> dipilih</span>
  </span>
)

// A filter menu's button, marked while any of its values is ticked
function FilterTrigger({ label, ticked }: { label: string; ticked: number }) {
  return (
    <DropdownMenuTrigger asChild>
      <Button variant={ticked ? 'secondary' : 'outline'} size="sm" className={ticked ? 'border-primary text-primary' : undefined}>
        {label}
        {ticked > 0 && <Badge n={ticked} />}
        <ChevronDownIcon />
      </Button>
    </DropdownMenuTrigger>
  )
}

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
  return (
    <DropdownMenu>
      <FilterTrigger label={facet.label} ticked={selected.length} />
      <DropdownMenuContent align="start" className="max-h-80 min-w-56 overflow-y-auto">
        <FacetItems facet={facet} counts={counts} selected={selected} onToggle={onToggle} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * A list's filter buttons, then a removable chip per ticked value and "Hapus semua filter". Facet order is the chip order.
 * The facets in `more` sit under one "Filter lain" button, a submenu each. A facet in `chipless` gets no chip: the page
 * shows its pick another way (the Mahasiswa payment tabs).
 */
export function FilterBar<K extends string>({
  facets,
  counts,
  selected,
  onToggle,
  onClear,
  more = [],
  chipless = [],
}: {
  facets: Facet<K>[]
  counts?: Record<K, FacetCount[]>
  selected: Partial<Record<K, readonly string[]>>
  onToggle: (key: K, value: string) => void
  onClear: () => void
  more?: readonly K[]
  chipless?: readonly K[]
}) {
  // An id-valued filter (a dosen) is named by the label the API sends with its counts
  const name = (f: Facet<K>, value: string) => counts?.[f.key].find((c) => c.value === value)?.label ?? f.name(value)
  const chips = facets.filter((f) => !chipless.includes(f.key)).flatMap((f) => (selected[f.key] ?? []).map((value) => ({ f, value })))
  const extra = facets.filter((f) => more.includes(f.key))
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {facets
          .filter((f) => !more.includes(f.key))
          .map((f) => (
            <FilterButton key={f.key} facet={f} counts={counts?.[f.key] ?? []} selected={selected[f.key] ?? []} onToggle={(v) => onToggle(f.key, v)} />
          ))}
        {extra.length > 0 && (
          <DropdownMenu>
            <FilterTrigger label="Filter lain" ticked={extra.reduce((n, f) => n + (selected[f.key]?.length ?? 0), 0)} />
            <DropdownMenuContent align="start" className="min-w-56">
              {extra.map((f) => {
                const ticked = selected[f.key]?.length ?? 0
                return (
                  <DropdownMenuSub key={f.key}>
                    <DropdownMenuSubTrigger>
                      <span className="flex-1">{f.label}</span>
                      {ticked > 0 && <Badge n={ticked} />}
                    </DropdownMenuSubTrigger>
                    {/* In a portal, so the open menu's own animation and overflow can't clip it */}
                    <DropdownMenuPortal>
                      <DropdownMenuSubContent className="max-h-80 min-w-56 overflow-y-auto">
                        <FacetItems facet={f} counts={counts?.[f.key] ?? []} selected={selected[f.key] ?? []} onToggle={(v) => onToggle(f.key, v)} />
                      </DropdownMenuSubContent>
                    </DropdownMenuPortal>
                  </DropdownMenuSub>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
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
