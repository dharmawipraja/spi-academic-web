import { DAY_LABELS, hourRange, minutes, placeInLanes, jamRange } from '@/lib/schedule'
import { EntryTitle } from './week-view'
import type { WeekEntry } from './week-view'

const HOUR_PX = 48
// The narrowest a day gets: a lane wide enough for a jam range on one line when classes meet at once (a clash), a
// little less for a day of one lane so a week still fits 36rem
const dayRem = (lanes: number) => (lanes > 1 ? lanes * 6 : 5)

// A week as a calendar: one column per day, Senin to Sabtu (Minggu only when a class falls on it), time running down.
// Needs about 36rem; below that, show WeekView instead. A day with more lanes than fit scrolls sideways, the hours staying put.
export function WeekGrid({ entries, dates }: { entries: WeekEntry[]; dates?: Record<number, string> }) {
  const [from, to] = hourRange(entries)
  const days = [1, 2, 3, 4, 5, 6, ...(entries.some((e) => e.day === 7) ? [7] : [])]
  const placed = days.map((d) => ({ d, lanes: placeInLanes(entries.filter((e) => e.day === d)) }))
  const height = (to - from) * HOUR_PX
  const y = (hhmm: string) => ((minutes(hhmm) - from * 60) / 60) * HOUR_PX
  const columns = placed.map((p) => `minmax(${dayRem(Math.max(1, ...p.lanes.map((x) => x.lanes)))}rem, 1fr)`).join(' ')
  return (
    <div className="grid overflow-x-auto text-xs" style={{ gridTemplateColumns: `2.75rem ${columns}` }}>
      <div className="sticky left-0 z-10 bg-background" />
      {days.map((d) => (
        <div key={d} className="border-b pb-1 text-center font-medium" aria-hidden>
          {dates?.[d] ?? DAY_LABELS[d]}
        </div>
      ))}
      <div className="sticky left-0 z-10 bg-background" style={{ height }} aria-hidden>
        {Array.from({ length: to - from }, (_, i) => (
          <span key={i} className="absolute right-2 text-muted-foreground tabular-nums" style={{ top: i * HOUR_PX + 2 }}>
            {String(from + i).padStart(2, '0')}.00
          </span>
        ))}
      </div>
      {placed.map(({ d, lanes: dayLanes }) => (
        <ul
          key={d}
          aria-label={DAY_LABELS[d]}
          className="relative border-l"
          style={{ height, backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${HOUR_PX}px)` }}
        >
          {dayLanes.map(({ item: e, lane, lanes }, i) => (
            <li
              key={i}
              className={`absolute overflow-hidden rounded-md border-l-4 bg-background bg-linear-to-r from-primary/10 to-primary/10 px-1.5 py-1 leading-4 ${e.clashed ? 'border-destructive ring-1 ring-destructive' : 'border-primary'} ${e.muted ? 'opacity-50' : ''}`}
              style={{ top: y(e.startsAt) + 1, height: y(e.endsAt) - y(e.startsAt) - 2, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
            >
              <span className="block font-medium wrap-break-word">
                {/* The whole block opens it; the control sits on the title so it reads as one name to a screen reader */}
                <EntryTitle e={e} cover />
              </span>
              <span className="block text-muted-foreground tabular-nums">{jamRange(e.startsAt, e.endsAt)}</span>
              {e.room && <span className="block truncate text-muted-foreground">{e.room}</span>}
              {e.subtitle && <span className="block truncate text-muted-foreground">{e.subtitle}</span>}
              {e.badges?.map((b) => (
                <span key={b} className="block truncate text-muted-foreground">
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
