import { WeekGrid } from './week-grid'
import { IstirahatTimes, WeekView } from './week-view'
import type { WeekEntry } from './week-view'

type Slot = { day: number; startsAt: string; endsAt: string; room: string | null }
type CalendarClass = { course: { code: string; name: string }; slots: Slot[] }

// One timetable: a week grid where there is room for it (about 36rem), the day-by-day list below that, and the classes
// that have no jadwal yet named underneath so none goes missing. With `offeringIdOf`, each class opens its page.
export function WeekCalendar<C extends CalendarClass>({ classes, describe, offeringIdOf }: {
  classes: C[]
  describe: (c: C) => { title: string; subtitle: string }
  offeringIdOf?: (c: C) => string
}) {
  const entries: WeekEntry[] = classes.flatMap((c) => c.slots.map((s) => ({ ...s, ...describe(c), offeringId: offeringIdOf?.(c) })))
  const unscheduled = classes.filter((c) => !c.slots.length)
  return (
    <div className="@container flex flex-col gap-2">
      {entries.length > 0 && (
        <>
          <IstirahatTimes />
          <div className="hidden @xl:block">
            <WeekGrid entries={entries} />
          </div>
          <div className="@xl:hidden">
            <WeekView entries={entries} />
          </div>
        </>
      )}
      {unscheduled.length > 0 && (
        <p className="text-sm text-muted-foreground">Belum ada jadwal: {unscheduled.map((c) => `${c.course.code} ${c.course.name}`).join(', ')}</p>
      )}
    </div>
  )
}
