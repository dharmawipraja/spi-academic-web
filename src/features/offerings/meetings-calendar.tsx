import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { components } from '@/lib/api/schema'
import { addDays, formatHariTanggal, meetingLabels, usualRoomOf, weekEntries, weekOf, weekdayOf } from '@/lib/meetings'
import { JAM_ISTIRAHAT, clashLine, findClashes, jam, jamRange } from '@/lib/schedule'
import type { ClashClass } from '@/lib/schedule'
import type { KelasEntry } from './kelas-timetable'
import { MeetingForm } from './meeting-form'
import { useCanChange } from '@/hooks/use-can-change'
import { useClashClass, useMeetingsBetween } from './use-term-offerings'
import { WeekGrid } from './week-grid'
import { WeekView } from './week-view'

type Offering = components['schemas']['ClassOffering']
type WeekMeeting = components['schemas']['WeekMeeting']


/**
 * The staff Kalender: a real week built from meetings (pertemuan), every kelas at once or one kelas. A changed meeting is
 * marked, a cancelled one faded, a moved one shows at its new date and faded at its old one. Clicking opens Ubah pertemuan,
 * or with readOnly (Pimpinan, a closed semester) the class page.
 */
// today: WITA's today (todayWita), YYYY-MM-DD
export function MeetingsCalendar({ termId, from, today, offerings, cohortId, readOnly, onWeek }: {
  termId: string
  readOnly: boolean
  today: string
  from: string
  offerings: Offering[]
  cohortId?: string
  onWeek: (from: string | undefined) => void
}) {
  const to = addDays(from, 6)
  const week = useMeetingsBetween(termId, from, to)
  const [open, setOpen] = useState<WeekMeeting | null>(null)
  const offeringOf = (id: string) => offerings.find((o) => o.id === id)
  // The kelas programs of a meeting's class (Staf Akademik only, as on the jadwal step), so two classes of one mixed kelas
  // that share no student are no kelas clash. Pimpinan gets no programs, so no kelas clash, only dosen and room ones
  const toClash = useClashClass(termId, useCanChange())
  const programsOf = (id: string) => { const o = offeringOf(id); return o ? toClash(o).programs : undefined }
  const shown = (week.data?.items ?? []).filter((m) => offeringOf(m.offering.id) && (!cohortId || m.offering.cohort.id === cohortId))
  const dates = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [i + 1, formatHariTanggal(addDays(from, i))]))

  // Clashes on each date, among every kelas's meetings that take place; with one kelas shown, those that touch it
  const live = (week.data?.items ?? []).filter((m) => !m.cancelledReason && m.date >= from && m.date <= to)
  const clashes = findClashes(live.map((m): ClashClass => ({
    id: m.id, title: `${m.offering.course.code} ${m.offering.course.name}`, kelas: m.offering.cohort, lecturers: m.lecturers, programs: programsOf(m.offering.id),
    slots: [{ day: m.date, startsAt: m.startsAt, endsAt: m.endsAt, roomId: m.room?.id ?? null, room: m.room?.name ?? null }],
  }))).filter((c) => !cohortId || shown.some((m) => m.id === c.a.id || m.id === c.b.id))
  const clashed = new Set(clashes.flatMap((c) => [c.a.id, c.b.id]))

  const entries: KelasEntry[] = weekEntries(shown, from, to).map(({ meeting: m, date, ghost }) => {
    const slots = offeringOf(m.offering.id)?.slots ?? []
    const usual = usualRoomOf(m, slots)
    // The old slot of a moved meeting keeps the weekly jadwal's times
    const usualEnd = slots.find((s) => s.day === weekdayOf(m.originalDate) && s.startsAt === m.originalStartsAt)?.endsAt
    return {
      key: `${m.id}${ghost ? '-asal' : ''}`,
      cohortId: m.offering.cohort.id,
      day: weekdayOf(date),
      startsAt: jam(ghost ? m.originalStartsAt : m.startsAt),
      endsAt: jam(ghost ? (usualEnd ?? m.endsAt) : m.endsAt),
      room: ghost ? usual : (m.room?.name ?? null),
      title: `${m.offering.course.code} ${m.offering.course.name}`,
      subtitle: ghost ? '' : m.lecturers.map((l) => l.name).join(', '),
      badges: ghost ? [`Dipindah ke ${formatHariTanggal(m.date)}`] : meetingLabels(m, usual),
      muted: ghost || !!m.cancelledReason,
      clashed: !ghost && clashed.has(m.id),
      ...(readOnly ? { offeringId: m.offering.id } : { onOpen: () => setOpen(m) }),
    }
  })
  const isThisWeek = weekOf(today).from === from
  // Semua kelas: each kelas its own week, in the API's order (jurusan, program, newest tahun masuk, label)
  const kelasShown = offerings.filter((o, i) => offerings.findIndex((x) => x.cohort.id === o.cohort.id) === i)
  const calendar = (items: KelasEntry[]) => (
    <div className="@container">
      <div className="hidden @xl:block">
        <WeekGrid entries={items} dates={dates} breaks={JAM_ISTIRAHAT} />
      </div>
      <div className="@xl:hidden">
        <WeekView entries={items} dates={dates} />
      </div>
    </div>
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => onWeek(addDays(from, -7))}>
          ‹ Minggu sebelumnya
        </Button>
        <Button variant={isThisWeek ? 'secondary' : 'outline'} size="sm" aria-pressed={isThisWeek} onClick={() => onWeek(undefined)}>
          Minggu ini
        </Button>
        <Button variant="outline" size="sm" onClick={() => onWeek(addDays(from, 7))}>
          Minggu berikutnya ›
        </Button>
        <span className="text-sm font-medium">
          {formatHariTanggal(from)} – {formatHariTanggal(to)} {to.slice(0, 4)}
        </span>
      </div>
      {week.isError ? (
        <p className="text-sm text-destructive">Gagal memuat pertemuan minggu ini.</p>
      ) : !week.data ? (
        <p className="text-sm text-muted-foreground">Memuat pertemuan…</p>
      ) : (
        <>
          {clashes.length > 0 && (
            <details className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <summary className="cursor-pointer font-medium text-destructive">{clashes.length} jadwal bentrok minggu ini</summary>
              <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
                {clashes.map((c, i) => (
                  <li key={i}>{clashLine(c)}</li>
                ))}
              </ul>
            </details>
          )}
          {/* The grid's strips say these where there is room for it; for a screen reader this line always does */}
          {entries.length > 0 && (
            <div className="@container">
              <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground @xl:sr-only">
                {JAM_ISTIRAHAT.map((b) => (
                  <li key={b.name}>
                    {b.name} <span className="tabular-nums">{jamRange(b.startsAt, b.endsAt)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!entries.length && <p className="text-sm text-muted-foreground">Tidak ada pertemuan minggu ini.</p>}
          {entries.length > 0 &&
            (cohortId
              ? calendar(entries)
              : kelasShown.map((k) => {
                  const items = entries.filter((e) => e.cohortId === k.cohort.id)
                  return (
                    <section key={k.cohort.id} aria-labelledby={`kelas-${k.cohort.id}`} className="flex flex-col gap-2">
                      <h2 id={`kelas-${k.cohort.id}`} className="font-medium">
                        {k.cohort.name} <span className="text-sm font-normal text-muted-foreground">Semester ke-{k.semester}</span>
                      </h2>
                      {items.length ? calendar(items) : <p className="text-sm text-muted-foreground">Tidak ada pertemuan minggu ini.</p>}
                    </section>
                  )
                }))}
        </>
      )}
      {open && (
        <MeetingForm
          meeting={open}
          usualRoom={usualRoomOf(open, offeringOf(open.offering.id)?.slots ?? [])}
          offering={{ id: open.offering.id, termId, courseId: open.offering.course.id, title: `${open.offering.course.code} ${open.offering.course.name}`, cohort: open.offering.cohort }}
          linkToOffering
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}
