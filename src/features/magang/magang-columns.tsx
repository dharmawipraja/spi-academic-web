import { Link } from '@tanstack/react-router'
import { MoreHorizontalIcon } from 'lucide-react'
import type { Column } from '@/components/data-table'
import { Empty } from '@/components/detail-sections'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SisaBayar } from '@/features/students/sisa-bayar'
import { clipped, type Student } from '@/features/students/student-table'
import { formatTanggal, todayWita } from '@/lib/format'
import { LEVEL_LABELS } from '@/lib/labels'
import { lamaText, type MagangList } from '@/lib/magang'
import { paymentState } from '@/lib/payment'
import type { STUDENT_SORTS } from '@/lib/student-filter'
import type { MagangAction } from './magang-dialog'

type SortKey = (typeof STUDENT_SORTS)[number]
type Col = Column<Student, SortKey>
// A row's action: one of the four dialogs, Luluskan, or Unggah laporan akhir
export type RowAction = MagangAction | 'luluskan' | 'upload'

// Each list's row menu, in the order staff reach for them
export const ROW_ACTIONS: Record<MagangList, { action: RowAction; label: string }[]> = {
  belum: [{ action: 'start', label: 'Mulai magang' }],
  sedang: [
    { action: 'finish', label: 'Kembali dari tempat magang' },
    { action: 'move', label: 'Pindah tempat' },
    { action: 'supervisor', label: 'Ganti dosen pembimbing' },
    { action: 'upload', label: 'Unggah laporan akhir' },
  ],
  menunggu_laporan: [
    { action: 'upload', label: 'Unggah laporan akhir' },
    { action: 'start', label: 'Mulai magang' },
  ],
  menunggu_lunas: [{ action: 'luluskan', label: 'Luluskan' }],
}

/** A row's menu label: after Berhenti the same action reads "Mulai magang lagi". */
export const rowLabel = (a: { action: RowAction; label: string }, s: Student) => (a.action === 'start' && s.magang.endedAs === 'berhenti' ? 'Mulai magang lagi' : a.label)

const date = (d: string | null) => (d ? formatTanggal(d) : <Empty />)

const NIM: Col = { key: 'nim', label: 'NIM', cell: (s) => <span className="font-mono">{s.nim}</span> }
// A real link, so Ctrl/Cmd-click opens a new tab; it stops the row's click, which opens the same page
const NAMA: Col = {
  key: 'name',
  label: 'Nama',
  cell: (s) => (
    <>
      <Link to="/manajemen/mahasiswa/$id" params={{ id: s.id }} search={{}} onClick={(e) => e.stopPropagation()} className="text-left hover:underline">
        {s.name}
      </Link>
      {s.magang.endedAs === 'berhenti' && s.ojtPartner && <div className="max-w-56 truncate text-xs text-muted-foreground" title={s.ojtPartner.name}>Pernah berhenti di {s.ojtPartner.name}</div>}
    </>
  ),
}
const PROGRAM: Col = {
  key: 'jurusan',
  label: 'Prodi',
  cell: (s) => (
    <span title={s.jurusan.name}>
      {s.jurusan.code} · {LEVEL_LABELS[s.level]}
    </span>
  ),
}
const TEMPAT: Col = { key: 'ojtPartner', label: 'Tempat magang', cell: (s) => clipped(s.ojtPartner?.name) }

// Biaya kuliah as staff read it here: Lunas, or what is still owed
const BIAYA: Col = { key: 'balance', label: 'Biaya kuliah', cell: (s) => (paymentState(s) === 'belum_lunas' ? <>sisa <SisaBayar student={s} /></> : <SisaBayar student={s} />) }
const KEMBALI: Col = { key: 'magangEndedOn', label: 'Kembali sejak', cell: (s) => date(s.magang.endedOn) }

// Who, which kelas, then for those under way or back: where, with whom, since when and how long
const LIST_COLUMNS: Record<MagangList, Col[]> = {
  belum: [NIM, NAMA, PROGRAM, { key: 'angkatan', label: 'Angkatan', cell: (s) => s.angkatan }, { label: 'Kelas', cell: (s) => clipped(s.cohort?.name) }],
  sedang: [
    NIM,
    NAMA,
    PROGRAM,
    TEMPAT,
    { key: 'supervisor', label: 'Dosen pembimbing', cell: (s) => clipped(s.supervisor?.name) },
    { key: 'magangStartedOn', label: 'Mulai magang', cell: (s) => date(s.magang.startedOn) },
    { label: 'Lama', cell: (s) => lamaText(s.magang.startedOn, todayWita()) },
  ],
  menunggu_laporan: [NIM, NAMA, PROGRAM, TEMPAT, KEMBALI, { label: 'Menunggu', title: 'Lama menunggu sejak kembali dari tempat magang', cell: (s) => lamaText(s.magang.endedOn, todayWita()) }, BIAYA],
  menunggu_lunas: [NIM, NAMA, PROGRAM, TEMPAT, { label: 'Laporan diterima', cell: (s) => date(s.magang.laporan?.receivedOn ?? null) }, BIAYA],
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
              {rowLabel(a, s)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
]
