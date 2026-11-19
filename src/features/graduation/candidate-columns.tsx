import { type Column, OpenButton } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { type Candidate, type CandidateSort, closedOutcomeText, waitingText, whatsappUrl } from '@/lib/graduation'
import { LEVEL_LABELS, WISUDA_WORD_LABELS, WISUDA_WORD_TONES } from '@/lib/labels'

/** Which list the rows belong to: a gelombang (open or closed), the waiting list or Batal wisuda. */
export type CandidateList = 'open' | 'closed' | 'menunggu' | 'batal'
type Col = Column<Candidate, CandidateSort>

export const WordBadge = ({ word }: { word: Candidate['word'] }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${WISUDA_WORD_TONES[word]}`}>
    <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
    {WISUDA_WORD_LABELS[word]}
  </span>
)

/** The No HP as a WhatsApp link (a stopped click, so the row doesn't open) */
export function Phone({ phone }: { phone: string | null }) {
  const wa = whatsappUrl(phone)
  if (!phone || !wa) return <span className="text-muted-foreground">–</span>
  return (
    <a href={wa} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="whitespace-nowrap hover:underline" aria-label={`Kirim WhatsApp ke ${phone}`}>
      {phone} <span className="text-xs text-muted-foreground">(WA)</span>
    </a>
  )
}

const NIM: Col = { key: 'nim', label: 'NIM', cell: (c) => <span className="font-mono">{c.nim}</span> }
const NAMA: Col = { key: 'name', label: 'Nama', cell: (c, open) => <OpenButton onOpen={() => open(c)}>{c.name}</OpenButton> }
const PRODI: Col = { label: 'Prodi', cell: (c) => `${c.jurusan} · ${LEVEL_LABELS[c.level]}` }
const HP: Col = { label: 'No HP', cell: (c) => <Phone phone={c.phone} /> }

// oxlint-disable-next-line react/only-export-components -- a columns factory, not a component; fast refresh reloads this file whole
export const candidateColumns = (list: CandidateList, onIkutkanLagi: (c: Candidate) => void, onKoreksi: (c: Candidate) => void = () => {}, canKoreksi: (c: Candidate) => boolean = () => false): Col[] => {
  switch (list) {
    case 'open':
      return [
        NIM,
        NAMA,
        PRODI,
        HP,
        { label: 'Kurang', cell: (c) => (c.missing.length ? <ul>{c.missing.map((m) => <li key={m}>✗ {m}</li>)}</ul> : <span className="text-muted-foreground">✓ Lengkap</span>) },
        { key: 'status', label: 'Status', cell: (c) => <WordBadge word={c.word} /> },
      ]
    case 'menunggu':
      return [NIM, NAMA, PRODI, HP, { label: 'Menunggu karena', cell: (c) => waitingText(c) }, { label: 'Biaya wisuda', cell: (c) => (c.feePaidAt ? 'Sudah bayar' : '–') }]
    case 'batal':
      return [
        NIM,
        NAMA,
        { label: 'Alasan', className: 'whitespace-normal wrap-break-word', cell: (c) => c.batalReason ?? '–' },
        {
          label: 'Tindakan',
          cell: (c) => (
            <Button
              size="sm"
              variant="outline"
              onClick={(e) => {
                e.stopPropagation()
                onIkutkanLagi(c)
              }}
            >
              Ikutkan wisuda lagi
            </Button>
          ),
        },
      ]
    case 'closed':
      // No payment figures: they are today's, not the gelombang's
      return [
        NIM,
        NAMA,
        PRODI,
        { label: 'Hasil', className: 'whitespace-normal wrap-break-word', cell: (c) => closedOutcomeText(c) },
        {
          label: 'Tindakan',
          cell: (c) =>
            canKoreksi(c) ? (
              <Button
                size="sm"
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation()
                  onKoreksi(c)
                }}
              >
                Koreksi kehadiran
              </Button>
            ) : null,
        },
      ]
  }
}
