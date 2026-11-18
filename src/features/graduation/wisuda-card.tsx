import { useMyGraduation } from '@/features/me/use-my'
import { formatWita } from '@/lib/format'
import { WISUDA_WORD_LABELS } from '@/lib/labels'

/** The student portal's Wisuda card: view only, phone first. Rebuilt in W6; until then it says the word and the gelombang. */
export function WisudaCard() {
  const { data: g } = useMyGraduation()
  if (!g?.word) return null
  const round = g.round
  return (
    <section className="rounded-lg border p-4">
      <h2 className="font-semibold">Wisuda</h2>
      <p className="mt-1 text-sm">{WISUDA_WORD_LABELS[g.word]}{round ? ` · ${round.name}` : ''}</p>
      {g.word === 'terdaftar' && round?.ceremonyAt && <p className="text-sm text-muted-foreground">{formatWita(round.ceremonyAt)} WITA{round.location ? ` · ${round.location}` : ''}</p>}
    </section>
  )
}
