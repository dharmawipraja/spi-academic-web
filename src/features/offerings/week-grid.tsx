import { DAY_LABELS, hourRange, jamOf, minutes, placeInLanes, jamRange, openParts, textPart } from '@/lib/schedule'
import type { CSSProperties } from 'react'
import { EntryLines, EntryTitle } from './week-view'
import type { WeekEntry } from './week-view'
import type { Istirahat } from '@/lib/schedule'

// An hour and a half, SPI's usual class, holds a two-line title, the time, the room and the dosen
const HOUR_PX = 60
// The narrowest a day gets: a lane wide enough for a jam range on one line when classes meet at once (a clash), a
// little less for a day of one lane so a week still fits 36rem
const dayRem = (lanes: number) => (lanes > 1 ? lanes * 6 : 5)

// A week as a calendar: one column per day, Senin to Sabtu (Minggu only when a class falls on it), time running down.
// Needs about 36rem; below that, show WeekView instead. A day with more lanes than fit scrolls sideways, the hours staying put.
// breaks: drawn over the classes, Senin to Sabtu, so a class running through one shows the break there (the owner, 2026-12-24); the caller says their times in text, as the bands are hidden from a screen reader.
export function WeekGrid({ entries, dates, breaks = [] }: { entries: WeekEntry[]; dates?: Record<number, string>; breaks?: readonly Istirahat[] }) {
  const [from, to] = hourRange(entries)
  const days = [1, 2, 3, 4, 5, 6, ...(entries.some((e) => e.day === 7) ? [7] : [])]
  const placed = days.map((d) => ({ d, lanes: placeInLanes(entries.filter((e) => e.day === d)) }))
  const height = (to - from) * HOUR_PX
  const y = (hhmm: string) => ((minutes(hhmm) - from * 60) / 60) * HOUR_PX
  const columns = placed.map((p) => `minmax(${dayRem(Math.max(1, ...p.lanes.map((x) => x.lanes)))}rem, 1fr)`).join(' ')
  // Every cell is placed by hand, as the breaks lie over the day columns and auto-placement would make room for them
  const col = (i: number) => ({ gridColumn: i + 2 })
  return (
    <div className="grid overflow-x-auto text-xs" style={{ gridTemplateColumns: `2.75rem ${columns}` }}>
      <div className="sticky left-0 z-10 col-start-1 row-start-1 bg-background" />
      {days.map((d, i) => (
        <div key={d} className="row-start-1 border-b pb-1 text-center font-medium" style={col(i)} aria-hidden>
          {dates?.[d] ?? DAY_LABELS[d]}
        </div>
      ))}
      <div className="sticky left-0 z-10 col-start-1 row-start-2 bg-background" style={{ height }} aria-hidden>
        {Array.from({ length: to - from }, (_, i) => (
          <span key={i} className="absolute right-2 text-muted-foreground tabular-nums" style={{ top: i * HOUR_PX + 2 }}>
            {String(from + i).padStart(2, '0')}.00
          </span>
        ))}
      </div>
      {placed.map(({ d, lanes: dayLanes }, i) => (
        <ul
          key={d}
          aria-label={DAY_LABELS[d]}
          className="relative row-start-2 border-l"
          style={{ ...col(i), height, backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${HOUR_PX}px)` }}
        >
          {dayLanes.map(({ item: e, lane, lanes }, n) => (
            <ClassBlock key={n} e={e} breaks={d <= 6 ? breaks : []} style={{ top: y(e.startsAt) + 1, height: y(e.endsAt) - y(e.startsAt) - 2, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }} />
          ))}
        </ul>
      ))}
      {breaks.length > 0 && (
        // One strip per break across Senin to Sabtu. A click goes through to the class under it
        <div className="pointer-events-none relative row-start-2" style={{ gridColumn: '2 / span 6', height }} aria-hidden>
          {breaks.map((b) => (
            <div
              key={b.name}
              className="absolute inset-x-0 flex items-center justify-center border-y bg-muted text-muted-foreground"
              style={{ top: y(b.startsAt), height: y(b.endsAt) - y(b.startsAt), backgroundImage: 'repeating-linear-gradient(135deg, var(--border) 0 1px, transparent 1px 8px)' }}
            >
              <span className="rounded-full bg-background px-2.5 py-0.5 font-medium">
                {b.name} <span className="font-normal tabular-nums">{jamRange(b.startsAt, b.endsAt)}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// One class, its text in a part no break covers and its name and time again in the others, so a class cut by a break reads as one.
// A class wholly inside a break stays on top of it, so it never vanishes.
function ClassBlock({ e, breaks, style }: { e: WeekEntry; breaks: readonly Istirahat[]; style: CSSProperties }) {
  const parts = openParts(e, breaks)
  const text = textPart(parts)
  const top = (at: number) => ((at - minutes(e.startsAt)) / 60) * HOUR_PX
  const tall = (p: [number, number]) => ((p[1] - p[0]) / 60) * HOUR_PX - 2
  return (
    <li
      className={`absolute overflow-hidden rounded-md border-l-4 bg-background bg-linear-to-r from-primary/10 to-primary/10 leading-4 ${text ? '' : 'z-1'} ${e.clashed ? 'border-destructive ring-1 ring-destructive' : 'border-primary'} ${e.muted ? 'opacity-50' : ''}`}
      style={style}
    >
      <div className="overflow-hidden px-1.5 py-1" style={text && { marginTop: top(text[0]), maxHeight: tall(text) }}>
        <span className="block font-medium wrap-break-word">
          {/* The whole block opens it; the control sits on the title so it reads as one name to a screen reader */}
          <EntryTitle e={e} cover />
        </span>
        <span className="block text-muted-foreground tabular-nums">{jamRange(e.startsAt, e.endsAt)}</span>
        <EntryLines e={e} />
      </div>
      {parts.filter((p) => p !== text && p[1] - p[0] >= 30).map((p) => (
        // Its name and own time; under an hour has room for the time only. A click goes through to the block
        <div key={p[0]} aria-hidden className="pointer-events-none absolute inset-x-0 overflow-hidden px-1.5 py-1" style={{ top: top(p[0]), maxHeight: tall(p) }}>
          {p[1] - p[0] >= 60 && <span className={`line-clamp-2 font-medium wrap-break-word ${e.muted ? 'line-through' : ''}`}>{e.title}</span>}
          <span className="block text-muted-foreground tabular-nums">
            {jamRange(jamOf(p[0]), jamOf(p[1]))}
            {text && p[0] > text[0] && ' · lanjutan'}
          </span>
        </div>
      ))}
    </li>
  )
}
