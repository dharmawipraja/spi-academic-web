import { type Column, OpenButton } from '@/components/data-table'
import { Empty } from '@/components/detail-sections'
import type { components } from '@/lib/api/schema'
import { formatTanggalWita } from '@/lib/format'
import { ALUMNI_STATUS_LABELS, ALUMNI_TONES, LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS, WISUDA_STATUS_LABELS, WISUDA_TONES } from '@/lib/labels'
import type { STUDENT_SORTS } from '@/lib/student-filter'
import { originLabel } from '@/lib/origin'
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

// The base columns keep full labels. The Database Mahasiswa table has many more columns, so NARROW_COLUMNS shortens some labels
// (full name in `title`), clips names harder and tightens padding; it still scrolls sideways slightly at 1280px with the sidebar open.
// Left to right: who, which kelas (in kelas-code order, "FBS D1 2026"), where they are now, then the amount at the edge.
export const STUDENT_COLUMNS: Column<Student, SortKey>[] = [
  { key: 'nim', label: 'NIM', cell: (s) => <span className="font-mono">{s.nim}</span> },
  {
    key: 'name',
    label: 'Nama',
    cell: (s, open) => <OpenButton onOpen={() => open(s)}>{s.name}</OpenButton>,
  },
  { label: 'NIK', cell: (s) => (s.nik ? <span className="font-mono text-xs">{s.nik}</span> : <Empty />) },
  { key: 'gender', label: 'L/P', title: 'Gender', cell: (s) => (s.gender === 'l' ? 'L' : 'P') },
  { key: 'jurusan', label: 'Jurusan', cell: (s) => <span title={s.jurusan.name}>{s.jurusan.code}</span> },
  { key: 'level', label: 'Program', cell: (s) => LEVEL_LABELS[s.level] },
  { label: 'Asal', cell: (s) => originLabel(s.origin) },
  { key: 'intakeYear', label: 'Tahun masuk', cell: (s) => s.intakeYear },
  { key: 'angkatan', label: 'Angkatan', cell: (s) => s.angkatan ?? <Empty /> },
  {
    key: 'status',
    label: 'Perkuliahan',
    title: 'Status perkuliahan',
    cell: (s) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONES[s.status]}`}>{STUDENT_STATUS_LABELS[s.status]}</span>,
  },
  {
    label: 'Wisuda',
    title: 'Status wisuda',
    cell: (s) => (s.graduation ? <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${WISUDA_TONES[s.graduation.wisudaStatus]}`}>{WISUDA_STATUS_LABELS[s.graduation.wisudaStatus]}</span> : <Empty />),
  },
  {
    label: 'Alumni',
    title: 'Status alumni',
    cell: (s) => (s.alumni ? <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ALUMNI_TONES[s.alumni.status]}`}>{ALUMNI_STATUS_LABELS[s.alumni.status]}</span> : <Empty />),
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

const SHORT_LABELS: Record<string, string> = { level: 'Prog.', intakeYear: 'Masuk', angkatan: 'Angk.', supervisor: 'Pemb.' }

export const NARROW_COLUMNS = STUDENT_COLUMNS.map((c) => {
  const short = c.key && SHORT_LABELS[c.key]
  const clip = c.key === 'ojtPartner' || c.key === 'supervisor' ? '[&>div]:max-w-20' : ''
  return { ...c, ...(short && { label: short, title: c.title ?? c.label }), className: `px-1 ${clip} ${c.className ?? ''}`.trim().replace(/\s+/g, ' ') }
})
