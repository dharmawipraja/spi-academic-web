import { CheckIcon, CircleIcon } from 'lucide-react'
import { useMyGraduation } from '@/features/me/use-my'
import { ceremonyLine, portalLines } from '@/lib/graduation'

/** The student portal's Wisuda card: view only, one column, phone first. The words come from `portalLines`, the same ones staff screens use. */
export function WisudaCard() {
  const { data: g, isError } = useMyGraduation()
  // A failed load says so instead of hiding the card (SAK-32)
  if (!g && isError) return <p className="rounded-lg border p-4 text-sm text-destructive">Gagal memuat data wisuda.</p>
  if (!g) return null
  const { headline, steps, sentence } = portalLines(g)
  return (
    <section className="rounded-lg border p-4 wrap-break-word">
      {headline && <p className="font-semibold">{headline}</p>}
      {steps.length > 0 && g.round && (
        <>
          <p className="mt-2 text-sm">Wisuda · {g.round.name}</p>
          <p className="text-sm text-muted-foreground">{ceremonyLine(g.round)}</p>
        </>
      )}
      {steps.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2 text-sm">
          {steps.map((s) => (
            <li key={s.text} className="flex gap-2">
              {s.mark === 'done' ? <CheckIcon aria-label="Selesai" className="mt-0.5 size-4 shrink-0 text-green-700 dark:text-green-400" /> : <CircleIcon aria-label="Belum" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
              <span className="min-w-0">
                {s.text}
                {s.detail && <span className="mt-0.5 block whitespace-pre-line wrap-break-word text-muted-foreground">{s.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {sentence && <p className="mt-2 text-sm">{sentence}</p>}
    </section>
  )
}
