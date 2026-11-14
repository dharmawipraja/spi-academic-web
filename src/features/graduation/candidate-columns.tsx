import { MoreHorizontalIcon } from 'lucide-react'
import { type Column, OpenButton } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { formatTanggalWita } from '@/lib/format'
import { type Candidate, GRADUATION_STATUS_LABELS, type GraduationStatus, actionFits, tuitionText } from '@/lib/graduation'
import { LEVEL_LABELS } from '@/lib/labels'

export type CandidateSort = 'nim' | 'name' | 'status'

export const GRADUATION_TONES: Record<GraduationStatus, string> = {
  belum_bayar: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  sudah_bayar: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  wisuda: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  tidak_ikut: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
  sudah_diwisuda: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  menunggu: 'bg-muted text-muted-foreground',
  dikeluarkan: 'bg-muted text-muted-foreground',
}

// `late`: the round is past its payment deadline, so students who haven't finished are flagged for staff to ask.
// `menu` adds the row menu with the actions that need a reason for one student: Tidak ikut (where it fits) and Keluarkan.
export type RowMenu = { onTidakIkut: (c: Candidate) => void; onRemove: (c: Candidate) => void }
export const candidateColumns = (late: boolean, menu?: RowMenu): Column<Candidate, CandidateSort>[] => [
  { key: 'nim', label: 'NIM', cell: (c) => <span className="font-mono">{c.nim}</span> },
  // A button, so keyboard and screen reader users can open the row's panel too (the row click is a mouse shortcut)
  { key: 'name', label: 'Nama', cell: (c, open) => <OpenButton onOpen={() => open(c)}>{c.name}</OpenButton> },
  { label: 'Jurusan', cell: (c) => `${c.jurusanCode} · ${LEVEL_LABELS[c.level]}` },
  {
    label: 'Laporan',
    title: 'Laporan akhir',
    cell: (c) => (
      <div>
        <a href={c.laporan.url} target="_blank" rel="noreferrer" title={c.laporan.name} className="underline" onClick={(e) => e.stopPropagation()}>
          Buka di Drive
        </a>
        <div className="text-xs text-muted-foreground">{formatTanggalWita(c.laporan.uploadedAt)}</div>
      </div>
    ),
  },
  {
    label: 'Biaya kuliah',
    cell: (c) => <span className={`tabular-nums ${c.tuition.lunas ? 'text-green-700 dark:text-green-400' : 'text-destructive'}`}>{tuitionText(c.tuition)}</span>,
  },
  { label: 'Biaya wisuda', cell: (c) => (c.feePaidAt ? 'Sudah' : <span className="text-muted-foreground">Belum</span>) },
  {
    key: 'status',
    label: 'Status wisuda',
    cell: (c) => (
      <div>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${GRADUATION_TONES[c.status]}`}>{GRADUATION_STATUS_LABELS[c.status]}</span>
        {late && (c.status === 'belum_bayar' || c.status === 'sudah_bayar') && <span className="ml-2 text-xs text-destructive">Lewat batas</span>}
        {c.reason && <div className="mt-1 max-w-56 truncate text-xs text-muted-foreground" title={c.reason}>{c.reason}</div>}
      </div>
    ),
  },
  ...(menu
    ? [
        {
          label: '',
          className: 'w-10',
          cell: (c: Candidate) => (
            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <Button variant="ghost" size="icon" aria-label={`Menu ${c.name}`}>
                  <MoreHorizontalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-auto" onClick={(e) => e.stopPropagation()}>
                {actionFits('tidak_ikut', c) && <DropdownMenuItem onSelect={() => menu.onTidakIkut(c)}>Tidak ikut wisuda</DropdownMenuItem>}
                <DropdownMenuItem variant="destructive" onSelect={() => menu.onRemove(c)}>
                  Keluarkan dari wisuda
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ),
        },
      ]
    : []),
]
