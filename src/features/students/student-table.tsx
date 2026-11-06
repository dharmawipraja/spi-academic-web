import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { components, paths } from '@/lib/api/schema'
import { formatAngkatan, formatRupiah, formatTanggalWita } from '@/lib/format'
import { LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS } from '@/lib/labels'

export type Student = components['schemas']['StudentSummary']
type Query = NonNullable<paths['/api/students']['get']['parameters']['query']>
export type SortKey = NonNullable<Query['sort']>
export type Dir = NonNullable<Query['dir']>

const COLUMNS: { key: SortKey; label: string; className?: string }[] = [
  { key: 'nim', label: 'NIM' },
  { key: 'name', label: 'Nama' },
  { key: 'gender', label: 'Gender' },
  { key: 'angkatan', label: 'Angkatan' },
  { key: 'level', label: 'Program' },
  { key: 'jurusan', label: 'Jurusan' },
  { key: 'status', label: 'Status pendidikan' },
  { key: 'balance', label: 'Pembayaran', className: 'text-right' },
]

export function StudentTable({
  items,
  sort,
  dir,
  onSort,
  selected,
  locked,
  onToggle,
  onTogglePage,
  onOpen,
  openId,
}: {
  items: Student[]
  sort: SortKey
  dir: Dir
  onSort: (key: SortKey) => void
  selected: Set<string>
  // Filter-mode selection covers every match, so single rows can't be unticked.
  locked: boolean
  onToggle: (id: string) => void
  onTogglePage: (checked: boolean) => void
  onOpen: (s: Student) => void
  // The row whose record is open in the side panel.
  openId?: string
}) {
  const picked = items.filter((s) => selected.has(s.id)).length
  const allPicked = items.length > 0 && picked === items.length
  return (
    // The box is the only scroller: the table's own overflow-x wrapper is turned off so the header can stick to this box.
    <div className="max-h-[70vh] overflow-auto rounded-md border md:max-h-full [&>[data-slot=table-container]]:overflow-visible">
      <Table>
        {/* A collapsed border stays behind when the header sticks, so the cells draw the line themselves. */}
        <TableHeader className="sticky top-0 z-10 bg-background [&_th]:shadow-[inset_0_-1px_0_var(--color-border)]">
          <TableRow>
            <TableHead className="w-10">
              <Checkbox
                aria-label="Pilih semua di halaman ini"
                checked={allPicked ? true : picked > 0 ? 'indeterminate' : false}
                disabled={locked}
                onCheckedChange={(c) => onTogglePage(c === true)}
              />
            </TableHead>
            {COLUMNS.map((c) => (
              <TableHead key={c.key} className={c.className} aria-sort={sort === c.key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className="inline-flex items-center gap-1 font-medium" onClick={() => onSort(c.key)}>
                  {c.label}
                  {sort === c.key && (dir === 'asc' ? <ArrowUpIcon className="size-3.5" /> : <ArrowDownIcon className="size-3.5" />)}
                </button>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((s) => (
            <TableRow
              key={s.id}
              className="cursor-pointer aria-[current=true]:bg-muted"
              aria-current={s.id === openId || undefined}
              data-state={selected.has(s.id) ? 'selected' : undefined}
              onClick={() => onOpen(s)}
            >
              <TableCell onClick={(e) => e.stopPropagation()}>
                <Checkbox aria-label={`Pilih ${s.name}`} checked={selected.has(s.id)} disabled={locked} onCheckedChange={() => onToggle(s.id)} />
              </TableCell>
              <TableCell className="font-mono">{s.nim}</TableCell>
              <TableCell>
                {/* The row click is for the mouse; this button gives keyboard users the same way in. */}
                <button
                  type="button"
                  className="text-left hover:underline"
                  onClick={(e) => {
                    e.stopPropagation()
                    onOpen(s)
                  }}
                >
                  {s.name}
                </button>
              </TableCell>
              <TableCell>{s.gender === 'l' ? 'L' : 'P'}</TableCell>
              <TableCell>{formatAngkatan(s.intakeYear, s.intakeTerm)}</TableCell>
              <TableCell>{LEVEL_LABELS[s.level]}</TableCell>
              <TableCell title={s.jurusan.name}>{s.jurusan.code}</TableCell>
              <TableCell>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONES[s.status]}`}>{STUDENT_STATUS_LABELS[s.status]}</span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {s.outstandingBalance > 0 ? (
                  <span className="text-destructive">{formatRupiah(s.outstandingBalance)}</span>
                ) : (
                  <span className="text-green-700 dark:text-green-400">Lunas</span>
                )}
                {/* The amount carries its own date, so a stale number never reads as current. */}
                {s.balanceUpdatedAt && <div className="text-xs text-muted-foreground">per {formatTanggalWita(s.balanceUpdatedAt)}</div>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

