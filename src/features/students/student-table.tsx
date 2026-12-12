import { Link } from '@tanstack/react-router'
import { CircleCheckIcon, CircleDashedIcon, ClockIcon, TriangleAlertIcon } from 'lucide-react'
import type { Column } from '@/components/data-table'
import { Empty } from '@/components/detail-sections'
import type { components } from '@/lib/api/schema'
import { ALUMNI_STATUS_LABELS, ALUMNI_TONES, INTAKE_WAVE_LABELS, LEVEL_LABELS, LOGIN_STATE_LABELS, LOGIN_STATE_TONES, STATUS_TONES, STUDENT_STATUS_LABELS, WISUDA_WORD_LABELS, WISUDA_WORD_TONES } from '@/lib/labels'
import type { STUDENT_SORTS } from '@/lib/student-filter'
import { magangColumn } from '@/lib/magang'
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

// The login state as an icon after the NIM: a different shape for each state, so colour alone never carries it, with the
// words on hover and for screen readers
const LOGIN_ICONS = { belum_aktif: CircleDashedIcon, menunggu: ClockIcon, kedaluwarsa: TriangleAlertIcon, aktif: CircleCheckIcon } as const

// One-line text cut at `width`, the full text on hover
const line = (text: string, width: string) => (
  <div className={`${width} truncate`} title={text}>
    {text}
  </div>
)

// The Mahasiswa list, 10 columns, one line per student (SAK-62): long text is cut and shown whole on hover, so more rows
// fit and the row heights stay even. Left to right: who, which program and since when, the three statuses, the magang,
// then the amount at the edge.
export const LIST_COLUMNS: Column<Student, SortKey>[] = [
  {
    key: 'nim',
    label: 'NIM',
    cell: (s) => {
      const Icon = LOGIN_ICONS[s.loginState]
      const label = `Akun login: ${LOGIN_STATE_LABELS[s.loginState]}`
      return (
        <span className="inline-flex items-center gap-1.5">
          <span className="font-mono">{s.nim}</span>
          <Icon aria-hidden className={`size-3.5 shrink-0 ${LOGIN_STATE_TONES[s.loginState]}`}>
            <title>{label}</title>
          </Icon>
          <span className="sr-only">{label}</span>
        </span>
      )
    },
  },
  {
    key: 'name',
    label: 'Nama',
    cell: (s) => (
      <div className="flex max-w-44 items-center gap-1.5">
        {/* A real link, so Ctrl/Cmd-click opens a new tab; it stops the row's click so this tab stays on the list. */}
        <Link to="/manajemen/mahasiswa/$id" params={{ id: s.id }} search={true} onClick={(e) => e.stopPropagation()} title={s.name} className="truncate text-left hover:underline">
          {s.name}
        </Link>
        {/* The same NIM on two rows reads as a duplicate without it */}
        {(s.hasLaterProgram || s.origin.fromProfileId) && <span className="shrink-0 rounded border px-1 text-[10px] text-muted-foreground">ada program lain</span>}
      </div>
    ),
  },
  {
    key: 'jurusan',
    label: 'Program',
    cell: (s) => (
      <span className="whitespace-nowrap" title={[s.jurusan.name, s.origin.kind !== 'baru' && originLabel(s.origin)].filter(Boolean).join(', ')}>
        {s.jurusan.code} {LEVEL_LABELS[s.level]}
        {/* A continued entry says where from, in short; the hover has the whole Asal */}
        {s.origin.kind !== 'baru' && s.origin.fromLevel && <span className={muted}> · dari {LEVEL_LABELS[s.origin.fromLevel]}</span>}
      </span>
    ),
  },
  { key: 'intakeYear', label: 'Masuk', title: 'Tahun masuk (angkatan)', cell: (s) => `${s.intakeYear} (${s.angkatan})` },
  { key: 'intakeWave', label: 'Gelombang', cell: (s) => INTAKE_WAVE_LABELS[s.intakeWave] },
  {
    key: 'status',
    label: 'Perkuliahan',
    title: 'Status perkuliahan',
    cell: (s) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONES[s.status]}`}>{STUDENT_STATUS_LABELS[s.status]}</span>,
  },
  {
    label: 'Wisuda',
    title: 'Status wisuda',
    cell: (s) =>
      s.graduation ? (
        <span className={`inline-flex max-w-32 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${WISUDA_WORD_TONES[s.graduation.word]}`} title={WISUDA_WORD_LABELS[s.graduation.word]}>
          <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
          <span className="truncate">{WISUDA_WORD_LABELS[s.graduation.word]}</span>
        </span>
      ) : (
        <Empty />
      ),
  },
  {
    label: 'Alumni',
    title: 'Status alumni',
    cell: (s) => (s.alumni ? <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ALUMNI_TONES[s.alumni.status]}`}>{ALUMNI_STATUS_LABELS[s.alumni.status]}</span> : <Empty />),
  },
  {
    key: 'ojtPartner',
    label: 'Magang',
    cell: (s) => {
      const text = magangColumn(s.status, s.magang, s.ojtPartner?.name)
      if (!text) return <Empty />
      // The pembimbing of a student on magang goes in the hover text, so the row stays one line
      return line(s.status === 'training' && s.supervisor ? `${text} (pembimbing ${s.supervisor.name})` : text, 'max-w-24')
    },
  },
  {
    key: 'balance',
    label: 'Pembayaran',
    className: 'text-right',
    cell: (s) => (
      <div className="tabular-nums">
        <SisaBayar student={s} />
      </div>
    ),
  },
]
