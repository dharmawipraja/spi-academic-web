import { Link } from '@tanstack/react-router'
import { MoreHorizontalIcon } from 'lucide-react'
import type { Column } from '@/components/data-table'
import { Empty } from '@/components/detail-sections'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SisaBayar } from '@/features/students/sisa-bayar'
import { clipped, type Student } from '@/features/students/student-table'
import { type MagangAct, magangActions } from '@/lib/entry-actions'
import { formatTanggal, todayWita } from '@/lib/format'
import { LEVEL_LABELS, hasTugasAkhir } from '@/lib/labels'
import { type ExamProgress, examNilaiText, lamaText, type MagangList, nilaiPassed } from '@/lib/magang'
import { paymentState } from '@/lib/payment'
import type { STUDENT_SORTS } from '@/lib/student-filter'

type SortKey = (typeof STUDENT_SORTS)[number]
type Col = Column<Student, SortKey>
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
// The Laporan diterima list has the most columns: its long headers wrap above values that don't, and Biaya kuliah's
// longer words ("Lunas, dikonfirmasi keuangan") wrap, so the row menu still fits at 1280 wide
const WRAP = 'whitespace-normal'
const BIAYA: Col = { key: 'balance', label: 'Biaya kuliah', className: `min-w-36 ${WRAP}`, cell: (s) => (paymentState(s) === 'belum_lunas' ? <>sisa <SisaBayar student={s} /></> : <SisaBayar student={s} />) }
const KEMBALI: Col = { key: 'magangEndedOn', label: 'Kembali sejak', cell: (s) => date(s.magang.endedOn) }
// An exam's nilai out of 100 (the average of its three dosen), else how many are in; one below the pass mark is marked, as
// Luluskan will skip it
// pick gives null where the exam isn't one of the row's (a tugas akhir on D1 or D2): empty
const nilai = (label: string, pick: (s: Student) => ExamProgress | null): Col => ({
  label,
  className: WRAP,
  cell: (s) => {
    const n = pick(s)
    if (!n) return <Empty />
    return <span className={n.average !== null && !nilaiPassed(n.average) ? 'whitespace-nowrap text-destructive' : 'whitespace-nowrap'}>{examNilaiText(n)}</span>
  },
})

const LAPORAN: Col = { label: 'Laporan diterima', className: WRAP, cell: (s) => <span className="whitespace-nowrap">{date(s.magang.laporan?.receivedOn ?? null)}</span> }
const UJIAN_LAPORAN = nilai('Nilai ujian laporan magang', (s) => s.magang.ujianLaporan)
// A D3's tugas akhir, as the list's Excel file has it: none given before the document is in (SAK-37)
const TUGAS_AKHIR = nilai('Nilai tugas akhir', (s) => (hasTugasAkhir(s.level) ? (s.magang.tugasAkhir ?? { average: null, done: 0 }) : null))

// Who, which kelas, then for those under way or back: where, with whom, since when and how long. No nilai while waiting
// for the laporan: the ujian laporan magang's parts need it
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
  tugas_akhir: [NIM, NAMA, PROGRAM, TEMPAT, LAPORAN, UJIAN_LAPORAN, BIAYA],
  menunggu_lunas: [NIM, NAMA, PROGRAM, TEMPAT, LAPORAN, UJIAN_LAPORAN, TUGAS_AKHIR, BIAYA],
}

/** The list's columns, and at the end the row menu: the row's own magang actions, as on its Magang card. No onAction
 * (Pimpinan, who only reads): no menu. */
export const magangColumns = (list: MagangList, onAction?: (action: MagangAct, s: Student) => void): Col[] => !onAction ? LIST_COLUMNS[list] : [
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
          {magangActions(s).map((a) => (
            <DropdownMenuItem key={a.action} onSelect={() => onAction(a.action, s)}>
              {a.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
]
