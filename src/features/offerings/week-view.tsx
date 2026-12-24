import { Link } from '@tanstack/react-router'
import { JAM_ISTIRAHAT, groupByDay, jamRange } from '@/lib/schedule'
import { useId } from 'react'

// offeringId: the class opens its page from the entry (staff only). For a real week (the staff Kalender): onOpen opens
// the meeting instead, muted fades a cancelled meeting or the old slot of a moved one, badges say what changed, clashed
// outlines it.
export type WeekEntry = {
  day: number; startsAt: string; endsAt: string; room: string | null; title: string; subtitle: string; offeringId?: string
  onOpen?: () => void; muted?: boolean; badges?: string[]; clashed?: boolean
}

/**
 * The entry's title: a button opening the meeting, a link to the class page, or plain text. `cover` stretches it over the
 * block and keeps it to two lines; the clamp sits inside the button, as a button counts as one line to a clamp around it.
 */
export function EntryTitle({ e, cover }: { e: WeekEntry; cover?: boolean }) {
  const over = cover ? 'block after:absolute after:inset-0' : ''
  const title = cover ? <span className="line-clamp-2">{e.title}</span> : e.title
  if (e.onOpen) {
    return (
      <button type="button" className={`text-left hover:underline ${over} ${e.muted ? 'line-through' : ''}`} onClick={e.onOpen}>
        {title}
      </button>
    )
  }
  if (e.offeringId) {
    return (
      <Link to="/manajemen/jadwal/$id" params={{ id: e.offeringId }} className={`underline-offset-4 hover:underline ${over} ${e.muted ? 'line-through' : ''}`}>
        {title}
      </Link>
    )
  }
  return <>{title}</>
}

/** Under a block's title in the grid: its room, subtitle and badges, a line each, cut to the block's width. */
export function EntryLines({ e }: { e: WeekEntry }) {
  return (
    <>
      {e.room && <span className="block truncate text-muted-foreground">{e.room}</span>}
      {e.subtitle && <span className="block truncate text-muted-foreground">{e.subtitle}</span>}
      {e.badges?.map((b) => (
        <span key={b} className="block truncate text-muted-foreground">
          {b}
        </span>
      ))}
    </>
  )
}

/**
 * SPI's breaks in words, above a week. WeekGrid's strips say them where there is room for it, so from there on only a
 * screen reader gets this. Inside a @container, as wide as the week.
 */
export function IstirahatTimes() {
  return (
    <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground @xl:sr-only">
      {JAM_ISTIRAHAT.map((b) => (
        <li key={b.name}>
          {b.name} <span className="tabular-nums">{jamRange(b.startsAt, b.endsAt)}</span>
        </li>
      ))}
    </ul>
  )
}

// One stacked card per day so it fits a 360px screen.
export function WeekView({ entries, dates }: { entries: WeekEntry[]; dates?: Record<number, string> }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-3">
      {groupByDay(entries).map((g) => (
        <section key={g.day} className="rounded-md border p-3" aria-labelledby={`${id}-${g.day}`}>
          <h2 id={`${id}-${g.day}`} className="mb-2 font-medium">{dates?.[g.day] ?? g.label}</h2>
          <ul className="flex flex-col gap-2">
            {g.items.map((e, i) => (
              <li key={i} className={`text-sm ${e.muted ? 'opacity-60' : ''} ${e.clashed ? 'rounded-md ring-1 ring-destructive' : ''}`}>
                <p className="text-muted-foreground">
                  {jamRange(e.startsAt, e.endsAt)}
                  {e.room ? `, ${e.room}` : ''}
                </p>
                <p className="font-medium wrap-break-word">
                  <EntryTitle e={e} />
                </p>
                {e.subtitle && <p className="text-muted-foreground wrap-break-word">{e.subtitle}</p>}
                {e.clashed && <p className="text-xs font-medium text-destructive">Bentrok</p>}
                {e.badges?.map((b) => (
                  <p key={b} className="text-xs text-muted-foreground">
                    {b}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
