import { type Column, OpenButton } from '@/components/data-table'
import { formatRupiah, formatTanggal } from '@/lib/format'
import type { Candidate } from '@/lib/graduation'
import { LEVEL_LABELS, WISUDA_WORD_LABELS, WISUDA_WORD_TONES } from '@/lib/labels'

export type CandidateSort = 'nim' | 'name' | 'status'

// Rebuilt in W4 with the row menu and the new actions; until then the columns only show where each student stands.
export const candidateColumns = (): Column<Candidate, CandidateSort>[] => [
  { key: 'nim', label: 'NIM', cell: (c) => <span className="font-mono">{c.nim}</span> },
  { key: 'name', label: 'Nama', cell: (c, open) => <OpenButton onOpen={() => open(c)}>{c.name}</OpenButton> },
  { label: 'Jurusan', cell: (c) => `${c.jurusan} · ${LEVEL_LABELS[c.level]}` },
  { label: 'Laporan', cell: (c) => (c.laporan ? formatTanggal(c.laporan.receivedOn) : '–') },
  { label: 'Biaya kuliah', cell: (c) => (c.lunas ? 'Lunas' : c.sisa === null ? 'Belum diisi' : formatRupiah(c.sisa)) },
  {
    key: 'status',
    label: 'Status wisuda',
    cell: (c) => (
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${WISUDA_WORD_TONES[c.word]}`}>
        <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
        {WISUDA_WORD_LABELS[c.word]}
      </span>
    ),
  },
]
