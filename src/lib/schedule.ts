export const DAY_LABELS: Record<number, string> = { 1: 'Senin', 2: 'Selasa', 3: 'Rabu', 4: 'Kamis', 5: 'Jumat', 6: 'Sabtu', 7: 'Minggu' }

export function formatSlot(s: { day: number; startsAt: string; endsAt: string; room: string | null }): string {
  return `${DAY_LABELS[s.day]} ${s.startsAt}-${s.endsAt}${s.room ? `, ${s.room}` : ''}`
}

export function groupByDay<T extends { day: number; startsAt: string }>(items: T[]): { day: number; label: string; items: T[] }[] {
  return Object.keys(DAY_LABELS)
    .map(Number)
    .map((day) => ({
      day,
      label: DAY_LABELS[day],
      items: items.filter((i) => i.day === day).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    }))
    .filter((g) => g.items.length > 0)
}

// Times are zero-padded HH:MM, so string comparison orders them.
export function slotTimeError(s: { startsAt: string; endsAt: string }): string | null {
  return s.startsAt && s.endsAt && s.endsAt <= s.startsAt ? 'Jam selesai harus setelah jam mulai' : null
}

type Slot = { day: number; startsAt: string; endsAt: string; room: string | null }

// One WeekView entry per slot of every offering.
export function slotEntries<T extends { slots: Slot[] }>(items: T[], describe: (item: T) => { title: string; subtitle: string }) {
  return items.flatMap((item) => item.slots.map((s) => ({ ...s, ...describe(item) })))
}

// "08:30" -> 510
export const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

// Whole hours the week grid shows: 08:00-17:00 at least, wider when a class starts earlier or ends later
export function hourRange(items: { startsAt: string; endsAt: string }[]): [number, number] {
  return [
    Math.min(8, ...items.map((i) => Math.floor(minutes(i.startsAt) / 60))),
    Math.max(17, ...items.map((i) => Math.ceil(minutes(i.endsAt) / 60))),
  ]
}

// One day's entries in side-by-side lanes, so two classes at the same time (a clash) both stay visible.
// Lanes are counted per group of entries that overlap, so a clash at 08:00 doesn't narrow the 13:00 class.
export function placeInLanes<T extends { startsAt: string; endsAt: string }>(items: T[]): { item: T; lane: number; lanes: number }[] {
  const out: { item: T; lane: number; lanes: number }[] = []
  let group: { item: T; lane: number; lanes: number }[] = []
  let laneEnds: number[] = []
  let groupEnd = -1
  const flush = () => {
    for (const g of group) g.lanes = laneEnds.length
    out.push(...group)
    group = []
    laneEnds = []
  }
  for (const item of [...items].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    const start = minutes(item.startsAt)
    const end = minutes(item.endsAt)
    if (start >= groupEnd) flush()
    let lane = laneEnds.findIndex((e) => e <= start)
    if (lane === -1) lane = laneEnds.push(end) - 1
    else laneEnds[lane] = end
    group.push({ item, lane, lanes: 0 })
    groupEnd = Math.max(groupEnd, end)
  }
  flush()
  return out
}

// The same rules as the API's ClassWeek, said before saving: within the campus day, and no two rows of one class at
// overlapping times on one day
export function weekError(rows: { day: number; startsAt: string; endsAt: string }[]): string | null {
  const filled = rows.filter((r) => r.startsAt && r.endsAt)
  if (filled.some((r) => r.startsAt < '06:00' || r.endsAt > '22:00')) return 'Jadwal harus di antara jam 06.00 dan 22.00'
  const clash = filled.some((a, i) => filled.some((b, j) => j > i && a.day === b.day && a.startsAt < b.endsAt && b.startsAt < a.endsAt))
  return clash ? 'Dua jadwal kelas kuliah ini bertumpuk pada hari yang sama' : null
}
