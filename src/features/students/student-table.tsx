import { type Column, OpenButton } from '@/components/data-table'
import { Empty } from '@/components/detail-sections'
import type { components } from '@/lib/api/schema'
import { formatTanggalWita } from '@/lib/format'
import { LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS } from '@/lib/labels'
import type { STUDENT_SORTS } from '@/lib/student-filter'
import { SisaBayar } from './sisa-bayar'

export type Student = components['schemas']['StudentSummary']
type SortKey = (typeof STUDENT_SORTS)[number]

// One line at most, the full text on hover; most students have none, shown as a muted dash.
const clipped = (text?: string | null) =>
  text ? (
    <div className="max-w-40 truncate" title={text}>
      {text}
    </div>
  ) : (
    <Empty />
  )

// Short labels keep the table inside a 1280px screen; `title` holds the full name, shown on hover.
// Left to right: who, which kelas (in kelas-code order, "FBS D1 2026"), where they are now, then the amount at the edge.
export const STUDENT_COLUMNS: Column<Student, SortKey>[] = [
  { key: 'nim', label: 'NIM', cell: (s) => <span className="font-mono">{s.nim}</span> },
  {
    key: 'name',
    label: 'Nama',
    cell: (s, open) => <OpenButton onOpen={() => open(s)}>{s.name}</OpenButton>,
  },
  { label: 'NIK', cell: (s) => (s.nik ? <span className="font-mono">{s.nik}</span> : <Empty />) },
  { key: 'gender', label: 'L/P', title: 'Gender', cell: (s) => (s.gender === 'l' ? 'L' : 'P') },
  { key: 'jurusan', label: 'Jurusan', cell: (s) => <span title={s.jurusan.name}>{s.jurusan.code}</span> },
  { key: 'level', label: 'Program', cell: (s) => LEVEL_LABELS[s.level] },
  { key: 'intakeYear', label: 'Tahun masuk', cell: (s) => s.intakeYear },
  { key: 'angkatan', label: 'Angkatan', cell: (s) => s.angkatan ?? <Empty /> },
  {
    key: 'status',
    label: 'Status',
    title: 'Status pendidikan',
    cell: (s) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONES[s.status]}`}>{STUDENT_STATUS_LABELS[s.status]}</span>,
  },
  { key: 'ojtPartner', label: 'Tempat OJT', cell: (s) => clipped(s.ojtPartner?.name) },
  { key: 'supervisor', label: 'Pembimbing', title: 'Dosen pembimbing', cell: (s) => clipped(s.supervisor?.name) },
  {
    key: 'balance',
    label: 'Pembayaran',
    className: 'text-right',
    cell: (s) => (
      <div className="tabular-nums">
        <SisaBayar student={s} />
        {/* The amount carries its own date, so a stale number never reads as current. */}
        {s.balanceUpdatedAt && s.totalFee !== null && <div className="text-xs text-muted-foreground">per {formatTanggalWita(s.balanceUpdatedAt)}</div>}
      </div>
    ),
  },
]
