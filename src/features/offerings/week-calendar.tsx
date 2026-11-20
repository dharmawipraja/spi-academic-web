import { slotEntries } from '@/lib/schedule'
import { WeekGrid } from './week-grid'
import { WeekView } from './week-view'

type Slot = { day: number; startsAt: string; endsAt: string; room: string | null }
type CalendarClass = { course: { code: string; name: string }; lecturers: { name: string }[]; slots: Slot[] }

// One timetable: a week grid where there is room for it (about 36rem), the day-by-day list below that,
// and the classes that have no jadwal yet named underneath so none goes missing
export function WeekCalendar({ classes }: { classes: CalendarClass[] }) {
  const entries = slotEntries(classes, (c) => ({ title: `${c.course.code} ${c.course.name}`, subtitle: c.lecturers.map((l) => l.name).join(', ') }))
  const unscheduled = classes.filter((c) => !c.slots.length)
  return (
    <div className="@container flex flex-col gap-2">
      {entries.length > 0 && (
        <>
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
