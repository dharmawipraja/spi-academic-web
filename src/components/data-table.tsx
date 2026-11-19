import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Dir } from '@/lib/list-search'

// A column without `key` can't be sorted. `title` holds a short label's full name, shown on hover.
export type Column<T, K extends string> = {
  key?: K
  label: string
  title?: string
  className?: string
  cell: (row: T, open: (row: T) => void) => ReactNode
}

// Rows ticked for a bulk action. `locked` means the whole filter result is picked, so single rows can't be unticked.
export type Selection<T> = { ids: Set<string>; locked: boolean; label: (row: T) => string; onToggle: (id: string) => void; onTogglePage: (checked: boolean) => void }

/** A server-sorted list: click a header to sort, a row to open its record. The header sticks while the rows scroll. */
export function DataTable<T, K extends string>({
  rows,
  rowKey,
  columns,
  sort,
  dir,
  onSort,
  onOpen,
  openId,
  selection,
}: {
  rows: T[]
  rowKey: (row: T) => string
  columns: Column<T, K>[]
  sort: K
  dir: Dir
  onSort: (key: K) => void
  onOpen: (row: T) => void
  // The row whose record is open in the side panel.
  openId?: string
  selection?: Selection<T>
}) {
  const picked = selection ? rows.filter((r) => selection.ids.has(rowKey(r))).length : 0
  return (
    // The box is the only scroller: the table's own overflow-x wrapper is turned off so the header can stick to this box.
    <div className="max-h-[70vh] overflow-auto rounded-md border md:max-h-full [&>[data-slot=table-container]]:overflow-visible">
      <Table>
        {/* A collapsed border stays behind when the header sticks, so the cells draw the line themselves. */}
        <TableHeader className="sticky top-0 z-10 bg-background [&_th]:shadow-[inset_0_-1px_0_var(--color-border)]">
          <TableRow>
            {selection && (
              <TableHead className="w-10">
                <Checkbox
                  aria-label="Pilih semua di halaman ini"
                  checked={rows.length > 0 && picked === rows.length ? true : picked > 0 ? 'indeterminate' : false}
                  disabled={selection.locked}
                  onCheckedChange={(c) => selection.onTogglePage(c === true)}
                />
              </TableHead>
            )}
            {columns.map((c) => (
              <TableHead key={c.label} className={c.className} title={c.title} aria-sort={c.key && sort === c.key ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                {c.key ? (
                  <button type="button" className="inline-flex items-center gap-1 font-medium" onClick={() => onSort(c.key!)}>
                    {c.label}
                    {sort === c.key && (dir === 'asc' ? <ArrowUpIcon className="size-3.5" /> : <ArrowDownIcon className="size-3.5" />)}
                  </button>
                ) : (
                  c.label
                )}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const id = rowKey(row)
            const ticked = selection?.locked || selection?.ids.has(id)
            return (
              <TableRow
                key={id}
                className="cursor-pointer aria-[current=true]:bg-muted"
                aria-current={id === openId || undefined}
                data-state={ticked ? 'selected' : undefined}
                onClick={() => onOpen(row)}
              >
                {selection && (
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox aria-label={`Pilih ${selection.label(row)}`} checked={!!ticked} disabled={selection.locked} onCheckedChange={() => selection.onToggle(id)} />
                  </TableCell>
                )}
                {columns.map((c) => (
                  <TableCell key={c.label} className={c.className}>
                    {c.cell(row, onOpen)}
                  </TableCell>
                ))}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

/** The row's main text as a button: the row click is for the mouse, this gives keyboard users the same way in. */
export function OpenButton({ onOpen, children }: { onOpen: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className="text-left hover:underline"
      onClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
    >
      {children}
    </button>
  )
}

type ListQuery = { data?: { items: readonly unknown[] }; isLoading: boolean; isError: boolean; error: Error | null; isFetching: boolean; refetch: () => unknown }

/** For a hand-built list table: the one row shown instead of rows while loading, after a failed load (with Coba lagi), or
 * when there are none. Renders nothing once rows are there. */
export function StateRow({ colSpan, query, empty }: { colSpan: number; query: ListQuery; empty: ReactNode }) {
  const { data, isLoading, isError, error, isFetching, refetch } = query
  const failed = isError && !data
  if (!failed && !isLoading && (data?.items.length ?? 1) > 0) return null
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="text-center whitespace-normal text-muted-foreground">
        {failed ? (
          <span role="alert" className="flex flex-wrap items-center justify-center gap-3 py-4">
            <span className="text-destructive">Data gagal dimuat. {error?.message}</span>
            <Button variant="outline" size="sm" disabled={isFetching} onClick={() => refetch()}>
              Coba lagi
            </Button>
          </span>
        ) : isLoading ? (
          'Memuat...'
        ) : (
          empty
        )}
      </TableCell>
    </TableRow>
  )
}
