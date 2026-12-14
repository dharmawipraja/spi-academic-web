import type { components } from '@/lib/api/schema'
import { DAY_LABELS, jamRange } from '@/lib/schedule'
import { EntryTitle } from './week-view'
import type { WeekEntry } from './week-view'

type Offering = components['schemas']['ClassOffering']

// Every kelas's week at once, the way rostering tools show a team: one row per kelas, one column per day, each meeting a
// chip in time order. A kelas name opens that kelas's own week; a chip opens the meeting (or the class, with no onOpen).
// entries: the week's meetings as calendar entries, each with its kelas; dates: the column headings ("Senin 15 Mar")
export type KelasEntry = WeekEntry & { key: string; cohortId: string }

export function KelasTimetable({ offerings, entries, dates, onPickKelas }: { offerings: Offering[]; entries: KelasEntry[]; dates?: Record<number, string>; onPickKelas: (cohortId: string) => void }) {
  // Rows keep the API's order: jurusan, program, newest tahun masuk, label
  const rows: { cohort: Offering['cohort']; semester: number; items: Offering[] }[] = []
  for (const o of offerings) {
    const row = rows.find((r) => r.cohort.id === o.cohort.id)
    if (row) row.items.push(o)
    else rows.push({ cohort: o.cohort, semester: o.semester, items: [o] })
  }
  const days = [1, 2, 3, 4, 5, 6, ...(entries.some((e) => e.day === 7) ? [7] : [])]

  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full min-w-[56rem] table-fixed border-collapse text-xs">
        <thead className="bg-muted/50">
          <tr>
            <th scope="col" className="w-40 p-2 text-left font-medium">
              Kelas
            </th>
            {days.map((d) => (
              <th key={d} scope="col" className="border-l p-2 text-left font-medium">
                {dates?.[d] ?? DAY_LABELS[d]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const unscheduled = r.items.filter((o) => !o.slots.length).length
            return (
              <tr key={r.cohort.id} className="border-t align-top">
                <th scope="row" className="p-2 text-left font-normal">
                  <button type="button" className="text-left font-medium underline-offset-4 hover:underline" onClick={() => onPickKelas(r.cohort.id)}>
                    {r.cohort.name}
                  </button>
                  <div className="text-muted-foreground">Semester ke-{r.semester}</div>
                  {unscheduled > 0 && <div className="text-destructive">{unscheduled} belum ada jadwal</div>}
                </th>
                {days.map((d) => (
                  <td key={d} className="border-l p-1">
                    <ul className="flex flex-col gap-1">
                      {entries
                        .filter((e) => e.cohortId === r.cohort.id && e.day === d)
                        .map((e) => (
                          <li
                            key={e.key}
                            className={`relative block rounded-md border-l-4 bg-primary/10 px-1.5 py-1 leading-4 hover:bg-primary/15 ${e.clashed ? 'border-destructive ring-1 ring-destructive' : 'border-primary'} ${e.muted ? 'opacity-50' : ''}`}
                          >
                            {e.clashed && <span className="block text-xs font-medium text-destructive">Bentrok</span>}
                            <span className="block font-medium tabular-nums">
                              {jamRange(e.startsAt, e.endsAt)}
                            </span>
                            <span className="line-clamp-2 wrap-break-word">
                              <EntryTitle e={e} cover />
                            </span>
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
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
