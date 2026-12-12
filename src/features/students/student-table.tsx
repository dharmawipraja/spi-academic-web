import { Link } from '@tanstack/react-router'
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

// The Mahasiswa list, 10 columns so it fits 1280px with the sidebar open. Left to right: who, which program and since
// when, the three statuses, the magang, then the amount at the edge.
export const LIST_COLUMNS: Column<Student, SortKey>[] = [
  {
    key: 'nim',
    label: 'NIM',
    // Akun login sits under the NIM, not in a column of its own: an 11th column pushes the list past 1280px
    cell: (s) => (
      <>
        <span className="font-mono">{s.nim}</span>
        <div className={`text-xs whitespace-nowrap ${LOGIN_STATE_TONES[s.loginState]}`} title="Akun login">
          {LOGIN_STATE_LABELS[s.loginState]}
        </div>
      </>
    ),
  },
  {
    key: 'name',
    label: 'Nama',
    // Nama and Program may wrap, so a long name or Asal never pushes the table past 1280px. Nama keeps 6.5rem, enough
    // for most words, and a longer word breaks rather than widen the list (SAK-20)
    className: 'min-w-26 whitespace-normal',
    cell: (s) => (
      <>
        {/* A real link, so Ctrl/Cmd-click opens a new tab; it stops the row's click so this tab stays on the list. */}
        <Link to="/manajemen/mahasiswa/$id" params={{ id: s.id }} search={true} onClick={(e) => e.stopPropagation()} className="text-left wrap-anywhere hover:underline">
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
    // The longest word (Menunggu gelombang wisuda berikutnya) wraps; on one line it alone pushed the list ~170px past
    // 1280px (SAK-20)
    className: 'whitespace-normal',
    cell: (s) => (s.graduation ? <span className={`inline-flex items-center gap-1.5 rounded-xl px-2 py-0.5 text-xs font-medium ${WISUDA_WORD_TONES[s.graduation.word]}`}><span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />{WISUDA_WORD_LABELS[s.graduation.word]}</span> : <Empty />),
  },
  {
    label: 'Alumni',
    title: 'Status alumni',
    cell: (s) => (s.alumni ? <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ALUMNI_TONES[s.alumni.status]}`}>{ALUMNI_STATUS_LABELS[s.alumni.status]}</span> : <Empty />),
  },
  {
    key: 'ojtPartner',
    label: 'Magang',
    className: 'min-w-26',
    cell: (s) => {
      const text = magangColumn(s.status, s.magang, s.ojtPartner?.name)
      if (!text) return <Empty />
      return (
        <>
          {/* Hotel names wrap rather than cut (W-23); 6.5rem at least, as 10rem pushed the list past 1280px (SAK-20) */}
          <div className="wrap-anywhere whitespace-normal">{text}</div>
          {s.status === 'training' && s.supervisor && <div className={muted}>{clipped(s.supervisor.name)}</div>}
        </>
      )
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
