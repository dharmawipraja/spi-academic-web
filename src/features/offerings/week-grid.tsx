import { DAY_LABELS, hourRange, minutes, placeInLanes, jamRange } from '@/lib/schedule'
import { EntryTitle } from './week-view'
import type { WeekEntry } from './week-view'

const HOUR_PX = 48

// A week as a calendar: one column per day, Senin to Sabtu (Minggu only when a class falls on it), time running down.
// Needs about 36rem; below that, show WeekView instead.
export function WeekGrid({ entries, dates }: { entries: WeekEntry[]; dates?: Record<number, string> }) {
  const [from, to] = hourRange(entries)
  const days = [1, 2, 3, 4, 5, 6, ...(entries.some((e) => e.day === 7) ? [7] : [])]
  const height = (to - from) * HOUR_PX
  const y = (hhmm: string) => ((minutes(hhmm) - from * 60) / 60) * HOUR_PX
  return (
    <div className="grid text-xs" style={{ gridTemplateColumns: `2.75rem repeat(${days.length}, minmax(0, 1fr))` }}>
      <div />
      {days.map((d) => (
        <div key={d} className="border-b pb-1 text-center font-medium" aria-hidden>
          {dates?.[d] ?? DAY_LABELS[d]}
        </div>
      ))}
      <div className="relative" style={{ height }} aria-hidden>
        {Array.from({ length: to - from }, (_, i) => (
          <span key={i} className="absolute right-2 text-muted-foreground tabular-nums" style={{ top: i * HOUR_PX + 2 }}>
            {String(from + i).padStart(2, '0')}.00
          </span>
        ))}
      </div>
      {days.map((d) => (
        <ul
          key={d}
          aria-label={DAY_LABELS[d]}
          className="relative border-l"
          style={{ height, backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${HOUR_PX}px)` }}
        >
          {placeInLanes(entries.filter((e) => e.day === d)).map(({ item: e, lane, lanes }, i) => (
            <li
              key={i}
              className={`absolute flex flex-col overflow-hidden rounded-md border-l-4 bg-background bg-linear-to-r from-primary/10 to-primary/10 px-1.5 py-1 leading-4 ${e.clashed ? 'border-destructive ring-1 ring-destructive' : 'border-primary'} ${e.muted ? 'opacity-50' : ''}`}
              style={{ top: y(e.startsAt) + 1, height: y(e.endsAt) - y(e.startsAt) - 2, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
            >
              <span className="line-clamp-2 font-medium wrap-break-word">
                {/* The whole block opens it; the control sits on the title so it reads as one name to a screen reader */}
                <EntryTitle e={e} cover />
              </span>
              <span className="text-muted-foreground tabular-nums">
                {jamRange(e.startsAt, e.endsAt)}
              </span>
              {e.room && <span className="truncate text-muted-foreground">{e.room}</span>}
              {e.subtitle && <span className="truncate text-muted-foreground">{e.subtitle}</span>}
              {e.badges?.map((b) => (
                <span key={b} className="truncate text-muted-foreground">
                  {b}
                </span>
              ))}
            </li>
          ))}
        </ul>
      ))}
    </div>
  )
}
