import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import type { useRowSelection } from '@/hooks/use-row-selection'

/** Floats over the bottom of the table while rows are ticked, so the table never shifts. `children` are the bulk actions. */
export function SelectionBar({ selection, total, children }: { selection: ReturnType<typeof useRowSelection>; total: number; children: ReactNode }) {
  if (selection.count === 0) return null
  return (
    <div className="absolute inset-x-0 bottom-4 z-20 mx-auto flex w-fit flex-wrap items-center gap-2 rounded-lg border bg-popover px-4 py-2 text-sm shadow-lg">
      <span className="tabular-nums">{selection.count} dipilih</span>
      {selection.canSelectAll && (
        <Button variant="link" size="sm" onClick={selection.selectAll}>
          Pilih semua {total} hasil filter
        </Button>
      )}
      {children}
      <Button size="sm" variant="outline" onClick={selection.clear}>
        Batal
      </Button>
    </div>
  )
}
