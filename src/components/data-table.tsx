import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Dir } from '@/lib/list-search'
import { sortAria } from '@/lib/sort-rows'

// A column without `key` can't be sorted. `title` holds a short label's full name, shown on hover. `className` goes on the
// header and the cells alike, so keep it to width and wrapping; style a cell's text inside `cell`.
export type Column<T, K extends string = never> = {
  key?: K
  label: string
  title?: string
  className?: string
  cell: (row: T, open: (row: T) => void) => ReactNode
}

// Rows ticked for a bulk action. `locked` means the whole filter result is picked, so single rows can't be unticked.
type Selection<T> = { ids: Set<string>; locked: boolean; label: (row: T) => string; onToggle: (id: string) => void; onTogglePage: (checked: boolean) => void }

// The list's query, for the row shown instead of rows: Memuat..., a failed load with Coba lagi, or `empty`
type ListState = { data?: unknown; isLoading: boolean; isError: boolean; error: Error | null; isFetching: boolean; refetch: () => unknown }

/**
 * A list: with `onSort`, clicking a column with a `key` sorts it on the server; with `onOpen`, clicking a row opens its
 * record (give keyboard users an OpenButton or a link in a cell too). The header sticks while the rows scroll.
 * With `query` and `empty`, an empty table says why: still loading, failed (with Coba lagi), or nothing there.
 */
export function DataTable<T, K extends string = never>({
  rows,
  rowKey,
  columns,
  sort,
  dir,
  onSort,
  onOpen,
  openId,
  selection,
  query,
  empty,
}: {
  rows: T[]
  rowKey: (row: T) => string
  columns: Column<T, K>[]
  sort?: K
  dir?: Dir
  onSort?: (key: K) => void
  onOpen?: (row: T) => void
  // The row whose record is open in the side panel.
  openId?: string
  selection?: Selection<T>
  query?: ListState
  empty?: ReactNode
}) {
  const picked = selection ? rows.filter((r) => selection.ids.has(rowKey(r))).length : 0
  const open = onOpen ?? (() => {})
  return (
    // The box is the only scroller: the table's own overflow-x wrapper is turned off so the header can stick to this box.
    <div className="max-h-[70vh] overflow-auto rounded-md border md:max-h-full *:data-[slot=table-container]:overflow-visible">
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
              <TableHead key={c.label} className={c.className} title={c.title} aria-sort={sortAria(!!c.key && sort === c.key, dir)}>
                {c.key && onSort ? (
                  <SortButton label={c.label} sorted={sort === c.key} dir={dir} onSort={() => onSort(c.key!)} />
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
                className={onOpen ? 'cursor-pointer aria-current:bg-muted' : undefined}
                aria-current={id === openId || undefined}
                data-state={ticked ? 'selected' : undefined}
                onClick={onOpen && (() => onOpen(row))}
              >
                {selection && (
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox aria-label={`Pilih ${selection.label(row)}`} checked={!!ticked} disabled={selection.locked} onCheckedChange={() => selection.onToggle(id)} />
                  </TableCell>
                )}
                {columns.map((c) => (
                  <TableCell key={c.label} className={c.className}>
                    {c.cell(row, open)}
                  </TableCell>
                ))}
              </TableRow>
            )
          })}
          {rows.length === 0 && <StateRow colSpan={columns.length + (selection ? 1 : 0)} query={query} empty={empty} />}
        </TableBody>
      </Table>
    </div>
  )
}

/**
 * A column header's label as a button that sorts by it: an arrow on the sorted one, a faint double arrow on the others so
 * they show they can be clicked (the owner, 2026-12-24). The arrow lies in the gap to the next column, or to the one before
 * in a text-right header, and takes no width: inline, the arrows pushed the Mahasiswa list 80px past 1280. Put `aria-sort`
 * on its header cell (sortAria). DataTable uses it; a plain table's header can too.
 */
export function SortButton({ label, sorted, dir, onSort }: { label: ReactNode; sorted: boolean; dir?: Dir; onSort: () => void }) {
  const Icon = !sorted ? ChevronsUpDownIcon : dir === 'desc' ? ArrowDownIcon : ArrowUpIcon
  return (
    <button type="button" className="group/sort relative font-medium" onClick={onSort}>
      {label}
      <Icon className={`absolute top-1/2 left-full ml-0.5 size-3 -translate-y-1/2 in-[.text-right]:right-full in-[.text-right]:left-auto in-[.text-right]:mr-0.5 in-[.text-right]:ml-0 ${sorted ? '' : 'opacity-40 group-hover/sort:opacity-100'}`} />
    </button>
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

// The one row an empty table shows: why it is empty. Nothing when there is nothing to say (no query and no `empty`).
function StateRow({ colSpan, query, empty }: { colSpan: number; query?: ListState; empty?: ReactNode }) {
  const failed = query?.isError && !query.data
  if (!failed && !query?.isLoading && empty === undefined) return null
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="text-center whitespace-normal text-muted-foreground">
        {failed ? (
          <span role="alert" className="flex flex-wrap items-center justify-center gap-3 py-4">
            <span className="text-destructive">Data gagal dimuat. {query.error?.message}</span>
            <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => query.refetch()}>
              Coba lagi
            </Button>
          </span>
        ) : query?.isLoading ? (
          'Memuat...'
        ) : (
          empty
        )}
      </TableCell>
    </TableRow>
  )
}
