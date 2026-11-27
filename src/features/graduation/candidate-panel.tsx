import { Link } from '@tanstack/react-router'
import { XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatRupiah, formatTanggal, formatTanggalWita } from '@/lib/format'
import { type Candidate, actionFits, waitingText } from '@/lib/graduation'
import { LEVEL_LABELS } from '@/lib/labels'
import { WISUDA_ACTION_LABELS, type WisudaAction } from '@/lib/entry-actions'
import { WordBadge, Phone } from './candidate-columns'

// The next step comes first and is the main button; the rest sit beside it as outline buttons
const ORDER: WisudaAction[] = ['ikutkan_gelombang', 'ikutkan_wisuda', 'tandai_bayar', 'hapus_tanda_bayar', 'tidak_ikut', 'batal']
// The next step follows the word: a Tidak ikut student comes back before anything else
const nextStep = (c: Candidate): WisudaAction | undefined => (c.word === 'tidak_ikut' ? 'ikutkan_gelombang' : c.word === 'batal' ? 'ikutkan_wisuda' : 'tandai_bayar')

type Need = { ok: boolean; text: string; who: string }

/** The three requirements, each with who fixes it */
const needs = (c: Candidate): Need[] => [
  { ok: !!c.laporan, text: c.laporan ? `Laporan akhir diterima ${formatTanggal(c.laporan.receivedOn)}` : 'Laporan akhir belum diunggah', who: 'Staf Akademik mengunggah' },
  { ok: !!c.feePaidAt, text: c.feePaidAt ? `Biaya wisuda dibayar ${formatTanggalWita(c.feePaidAt)}` : 'Biaya wisuda belum dibayar', who: 'Mahasiswa membayar, Staf Akademik menandai' },
  { ok: c.lunas, text: c.lunas ? 'Biaya kuliah lunas' : c.sisa === null ? 'Biaya kuliah belum diisi di kasir' : `Biaya kuliah belum lunas · sisa ${formatRupiah(c.sisa)}`, who: 'Mahasiswa melunasi di kasir' },
]

/** One student's side panel: the word, what is missing and who fixes it, the gelombang and why, No HP, and the actions that fit (one rule: `actionFits`). */
export function CandidatePanel({ c, pending, onAct, onClose }: { c: Candidate; pending: boolean; onAct: (action: WisudaAction, c: Candidate) => void; onClose: () => void }) {
  const fits = ORDER.filter((a) => actionFits(a, c))
  const next = fits.find((a) => a === nextStep(c))
  const why = c.word === 'menunggu' ? waitingText(c) : c.word === 'tidak_ikut' ? `Alasan: ${c.tidakIkutReason ?? '–'}` : c.word === 'batal' ? `Alasan: ${c.batalReason ?? '–'}` : ''
  return (
    <aside aria-label={`Wisuda ${c.name}`} className="flex flex-col gap-3 rounded-lg border p-4 text-sm lg:w-80 lg:shrink-0 lg:self-start">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold wrap-break-word">{c.name}</h2>
          <p className="text-muted-foreground">
            <span className="font-mono">{c.nim}</span> · {c.jurusan} {LEVEL_LABELS[c.level]}
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Tutup panel" onClick={onClose}>
          <XIcon />
        </Button>
      </div>
      <div>
        <WordBadge word={c.word} />
      </div>
      <ul className="flex flex-col gap-2">
        {needs(c).map((n) => (
          <li key={n.text}>
            <span aria-hidden>{n.ok ? '✓' : '✗'}</span> {n.text}
            {!n.ok && <div className="ml-4 text-xs text-muted-foreground">{n.who}</div>}
          </li>
        ))}
      </ul>
      <p className="wrap-break-word">
        {c.round ? `Gelombang: ${c.round.name}` : 'Belum masuk gelombang wisuda'}
        {why && <span className="block text-muted-foreground">{why}</span>}
      </p>
      <p>
        No HP: <Phone phone={c.phone} />
      </p>
      <div className="flex flex-wrap gap-2">
        {fits.map((a) => (
          <Button key={a} size="sm" variant={a === next ? 'default' : 'outline'} disabled={pending} onClick={() => onAct(a, c)}>
            {WISUDA_ACTION_LABELS[a]}
          </Button>
        ))}
      </div>
      <Button asChild variant="link" size="sm" className="self-start px-0">
        <Link to="/manajemen/mahasiswa/$id" params={{ id: c.studentProfileId }} search={{}}>
          Buka halaman lengkap
        </Link>
      </Button>
    </aside>
  )
}
