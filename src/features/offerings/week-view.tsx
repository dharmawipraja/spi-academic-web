import { Link } from '@tanstack/react-router'
import { groupByDay } from '@/lib/schedule'

// offeringId: the class opens its page from the entry (staff only)
export type WeekEntry = { day: number; startsAt: string; endsAt: string; room: string | null; title: string; subtitle: string; offeringId?: string }

// One stacked card per day so it fits a 360px screen.
export function WeekView({ entries }: { entries: WeekEntry[] }) {
  return (
    <div className="flex flex-col gap-3">
      {groupByDay(entries).map((g) => (
        <section key={g.day} className="rounded-md border p-3" aria-label={g.label}>
          <h2 className="mb-2 font-medium">{g.label}</h2>
          <ul className="flex flex-col gap-2">
            {g.items.map((e, i) => (
              <li key={i} className="text-sm">
                <p className="text-muted-foreground">
                  {e.startsAt}-{e.endsAt}
                  {e.room ? `, ${e.room}` : ''}
                </p>
                <p className="font-medium wrap-break-word">
                  {e.offeringId ? (
                    <Link to="/manajemen/kelas-kuliah/$id" params={{ id: e.offeringId }} className="underline-offset-4 hover:underline">
                      {e.title}
                    </Link>
                  ) : (
                    e.title
                  )}
                </p>
                {e.subtitle && <p className="text-muted-foreground wrap-break-word">{e.subtitle}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
