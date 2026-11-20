import { Link } from '@tanstack/react-router'
import type { components } from '@/lib/api/schema'
import { DAY_LABELS } from '@/lib/schedule'

type Offering = components['schemas']['ClassOffering']

// Every kelas's week at once, the way rostering tools show a team: one row per kelas, one column per day, each class a
// chip in time order. A kelas name opens that kelas's own week grid; a chip opens the class.
// clashed: `${offeringId}|${day}|${startsAt}` of rows in a clash, outlined in red
export function KelasTimetable({ offerings, clashed, onPickKelas }: { offerings: Offering[]; clashed: Set<string>; onPickKelas: (cohortId: string) => void }) {
  // Rows keep the API's order: jurusan, program, newest tahun masuk, label
  const rows: { cohort: Offering['cohort']; semester: number; items: Offering[] }[] = []
  for (const o of offerings) {
    const row = rows.find((r) => r.cohort.id === o.cohort.id)
    if (row) row.items.push(o)
    else rows.push({ cohort: o.cohort, semester: o.semester, items: [o] })
  }
  const days = [1, 2, 3, 4, 5, 6, ...(offerings.some((o) => o.slots.some((s) => s.day === 7)) ? [7] : [])]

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
                {DAY_LABELS[d]}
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
                {days.map((d) => {
                  const chips = r.items
                    .flatMap((o) => o.slots.filter((s) => s.day === d).map((s) => ({ o, s })))
                    .sort((a, b) => a.s.startsAt.localeCompare(b.s.startsAt))
                  return (
                    <td key={d} className="border-l p-1">
                      <ul className="flex flex-col gap-1">
                        {chips.map(({ o, s }) => (
                          <li key={`${o.id}${s.startsAt}`}>
                            <Link
                              to="/manajemen/kelas-kuliah/$id"
                              params={{ id: o.id }}
                              className={`block rounded-md border-l-4 bg-primary/10 px-1.5 py-1 leading-4 hover:bg-primary/15 ${clashed.has(`${o.id}|${d}|${s.startsAt}`) ? 'border-destructive ring-1 ring-destructive' : 'border-primary'}`}
                            >
                              {clashed.has(`${o.id}|${d}|${s.startsAt}`) && <span className="block text-xs font-medium text-destructive">Bentrok</span>}
                              <span className="block font-medium tabular-nums">
                                {s.startsAt}-{s.endsAt}
                              </span>
                              <span className="line-clamp-2 wrap-break-word">
                                {o.course.code} {o.course.name}
                              </span>
                              {s.room && <span className="block truncate text-muted-foreground">{s.room}</span>}
                              {o.lecturers.length > 0 && <span className="block truncate text-muted-foreground">{o.lecturers.map((l) => l.name).join(', ')}</span>}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
