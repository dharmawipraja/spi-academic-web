import { type Column, OpenButton } from '@/components/data-table'
import { clipped, type Student } from '@/features/students/student-table'
import { LEVEL_LABELS } from '@/lib/labels'
import type { STUDENT_SORTS } from '@/lib/student-filter'

type SortKey = (typeof STUDENT_SORTS)[number]

// Who, which kelas, then where they do their magang and with whom
export const MAGANG_COLUMNS: Column<Student, SortKey>[] = [
  { key: 'nim', label: 'NIM', cell: (s) => <span className="font-mono">{s.nim}</span> },
  {
    key: 'name',
    label: 'Nama',
    cell: (s, open) => <OpenButton onOpen={() => open(s)}>{s.name}</OpenButton>,
  },
  { key: 'jurusan', label: 'Jurusan', cell: (s) => <span title={s.jurusan.name}>{s.jurusan.code}</span> },
  { key: 'level', label: 'Program', cell: (s) => LEVEL_LABELS[s.level] },
  { key: 'intakeYear', label: 'Tahun masuk', cell: (s) => s.intakeYear },
  { key: 'ojtPartner', label: 'Tempat OJT', cell: (s) => clipped(s.ojtPartner?.name) },
  { key: 'supervisor', label: 'Pembimbing', title: 'Dosen pembimbing', cell: (s) => clipped(s.supervisor?.name) },
]
