import { Link } from '@tanstack/react-router'
import type { Column } from '@/components/data-table'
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
export const clipped = (text?: string | null) =>
  text ? (
    <div className="max-w-40 truncate" title={text}>
      {text}
    </div>
  ) : (
    <Empty />
  )

const muted = 'text-xs text-muted-foreground'

// The Mahasiswa list, 10 columns so it fits 1280px with the sidebar open. Left to right: who, which program and since
// when, the three statuses, the magang, then the amount at the edge.
export const LIST_COLUMNS: Column<Student, SortKey>[] = [
  { key: 'nim', label: 'NIM', cell: (s) => <span className="font-mono">{s.nim}</span> },
  {
    key: 'name',
    label: 'Nama',
    // Nama and Program may wrap, so a long name or Asal never pushes the table past 1280px
    className: 'whitespace-normal',
    cell: (s) => (
      <>
        {/* A real link, so Ctrl/Cmd-click opens a new tab; it stops the row's click so this tab stays on the list. */}
        <Link to="/manajemen/mahasiswa/$id" params={{ id: s.id }} search={true} onClick={(e) => e.stopPropagation()} className="text-left hover:underline">
          {s.name}
        </Link>
        {/* The same NIM on two rows reads as a duplicate without it */}
        {(s.hasLaterProgram || s.origin.fromProfileId) && <span className="ml-1.5 inline-block rounded border px-1 text-[10px] whitespace-nowrap text-muted-foreground">ada program lain</span>}
      </>
    ),
  },
  {
    key: 'jurusan',
    label: 'Program',
    className: 'whitespace-normal',
    cell: (s) => (
      <>
        <span title={s.jurusan.name}>
          {s.jurusan.code} {LEVEL_LABELS[s.level]}
        </span>
        {s.origin.kind !== 'baru' && <div className={muted}>{originLabel(s.origin)}</div>}
      </>
    ),
  },
  {
    key: 'intakeYear',
    label: 'Masuk',
    cell: (s) => (
      <>
        {s.intakeYear}
        <div className={muted}>angk. {s.angkatan}</div>
      </>
    ),
  },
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
  {
    key: 'ojtPartner',
    label: 'Magang',
    cell: (s) =>
      s.ojtPartner || s.supervisor ? (
        <>
          {clipped(s.ojtPartner?.name)}
          {s.supervisor && <div className={muted}>{clipped(s.supervisor.name)}</div>}
        </>
      ) : (
        <Empty />
      ),
  },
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
