import { Link } from '@tanstack/react-router'
import { MoreHorizontalIcon } from 'lucide-react'
import type { Column } from '@/components/data-table'
import { Empty } from '@/components/detail-sections'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { clipped, type Student } from '@/features/students/student-table'
import { formatTanggal } from '@/lib/format'
import { LEVEL_LABELS } from '@/lib/labels'
import { lamaText, type MagangList } from '@/lib/magang'
import type { STUDENT_SORTS } from '@/lib/student-filter'
import type { MagangAction } from './magang-dialog'

type SortKey = (typeof STUDENT_SORTS)[number]
type Col = Column<Student, SortKey>
// A row's action: one of the four dialogs, or Unggah laporan akhir
export type RowAction = MagangAction | 'upload'

// Each list's row menu, in the order staff reach for them
export const ROW_ACTIONS: Record<MagangList, { action: RowAction; label: string }[]> = {
  belum: [{ action: 'start', label: 'Mulai magang' }],
  sedang: [
    { action: 'finish', label: 'Kembali dari tempat magang' },
    { action: 'move', label: 'Pindah tempat' },
    { action: 'supervisor', label: 'Ganti dosen pembimbing' },
    { action: 'upload', label: 'Unggah laporan akhir' },
  ],
  menunggu_laporan: [{ action: 'upload', label: 'Unggah laporan akhir' }],
  // Luluskan arrives with the rebuilt list
  menunggu_lunas: [],
}

const date = (d: string | null) => (d ? formatTanggal(d) : <Empty />)

const NIM: Col = { key: 'nim', label: 'NIM', cell: (s) => <span className="font-mono">{s.nim}</span> }
// A real link, so Ctrl/Cmd-click opens a new tab; it stops the row's click, which opens the same page
const NAMA: Col = {
  key: 'name',
  label: 'Nama',
  cell: (s) => (
    <Link to="/manajemen/mahasiswa/$id" params={{ id: s.id }} search={{}} onClick={(e) => e.stopPropagation()} className="text-left hover:underline">
      {s.name}
    </Link>
  ),
}
const PROGRAM: Col = {
  key: 'jurusan',
  label: 'Jurusan',
  cell: (s) => (
    <span title={s.jurusan.name}>
      {s.jurusan.code} · {LEVEL_LABELS[s.level]}
    </span>
  ),
}
const TEMPAT: Col = { key: 'ojtPartner', label: 'Tempat magang', cell: (s) => clipped(s.ojtPartner?.name) }

const BACK_COLUMNS: Col[] = [
  NIM,
  NAMA,
  PROGRAM,
  TEMPAT,
  { key: 'magangEndedOn', label: 'Kembali', cell: (s) => date(s.magang.endedOn) },
  { label: 'Menunggu', title: 'Lama menunggu sejak kembali dari tempat magang', cell: (s) => lamaText(s.magang.endedOn) },
]

// Who, which kelas, then for those under way or back: where, with whom, since when and how long
const LIST_COLUMNS: Record<MagangList, Col[]> = {
  belum: [
    NIM,
    NAMA,
    { key: 'jurusan', label: 'Jurusan', cell: (s) => <span title={s.jurusan.name}>{s.jurusan.code}</span> },
    { key: 'level', label: 'Program', cell: (s) => LEVEL_LABELS[s.level] },
    { key: 'intakeYear', label: 'Tahun masuk', cell: (s) => s.intakeYear },
    { label: 'Kelas', cell: (s) => clipped(s.cohort?.name) },
  ],
  sedang: [
    NIM,
    NAMA,
    PROGRAM,
    TEMPAT,
    { key: 'supervisor', label: 'Dosen pembimbing', cell: (s) => clipped(s.supervisor?.name) },
    { key: 'magangStartedOn', label: 'Mulai', cell: (s) => date(s.magang.startedOn) },
    { label: 'Lama', cell: (s) => lamaText(s.magang.startedOn) },
  ],
  menunggu_laporan: BACK_COLUMNS,
  menunggu_lunas: BACK_COLUMNS,
}

/** The list's columns, and its row menu at the end. */
export const magangColumns = (list: MagangList, onAction: (action: RowAction, s: Student) => void): Col[] => [
  ...LIST_COLUMNS[list],
  {
    label: '',
    className: 'w-10',
    cell: (s) => (
      <DropdownMenu>
        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="icon" aria-label={`Menu ${s.name}`}>
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto" onClick={(e) => e.stopPropagation()}>
          {ROW_ACTIONS[list].map((a) => (
            <DropdownMenuItem key={a.action} onSelect={() => onAction(a.action, s)}>
              {a.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
]
