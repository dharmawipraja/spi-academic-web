export const DAY_LABELS: Record<number, string> = { 1: 'Senin', 2: 'Selasa', 3: 'Rabu', 4: 'Kamis', 5: 'Jumat', 6: 'Sabtu', 7: 'Minggu' }

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

/** A `YYYY-MM-DD` day as staff say it: "Senin 15 Mar". */
export function formatHariTanggal(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  return `${DAY_LABELS[d.getUTCDay() || 7]} ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]}`
}

export function formatSlot(s: { day: number; startsAt: string; endsAt: string; room: string | null }): string {
  return `${DAY_LABELS[s.day]} ${jamRange(s.startsAt, s.endsAt)}${s.room ? `, ${s.room}` : ''}`
}

export function groupByDay<T extends { day: number; startsAt: string }>(items: T[]): { day: number; label: string; items: T[] }[] {
  return Object.entries(DAY_LABELS)
    .map(([key, label]) => {
      const day = Number(key)
      return { day, label, items: items.filter((i) => i.day === day).sort((a, b) => a.startsAt.localeCompare(b.startsAt)) }
    })
    .filter((g) => g.items.length > 0)
}

// Times are zero-padded HH:MM, so string comparison orders them.
export function slotTimeError(s: { startsAt: string; endsAt: string }): string | null {
  return s.startsAt && s.endsAt && s.endsAt <= s.startsAt ? 'Jam selesai harus setelah jam mulai' : null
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
  let group: { item: T; lane: number }[] = []
  let laneEnds: number[] = []
  let groupEnd = -1
  const flush = () => {
    out.push(...group.map((g) => ({ ...g, lanes: laneEnds.length })))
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
    group.push({ item, lane })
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

// A class as the clash finder reads it
export type ClashClass = {
  id: string
  title: string
  kelas: { id: string; name: string }
  lecturers: { id: string; name: string }[]
  // The kelas programs whose students sit in the class, when known: two classes of one mixed kelas with none in common share
  // no student. Unknown means no kelas clash is claimed
  programs?: readonly string[]
  // day: a weekday (Senin 1 to Minggu 7) for the weekly jadwal, or a `YYYY-MM-DD` date for meetings
  slots: { day: number | string; startsAt: string; endsAt: string; roomId: string | null; room: string | null }[]
}
type ClashSide = { id: string; title: string; kelas: string; startsAt: string; endsAt: string }
export type Clash = { kind: 'kelas' | 'dosen' | 'ruang'; who: string; day: number | string; a: ClashSide; b: ClashSide }

// Two classes that share a kelas, a dosen or a room at overlapping times on one day. Only warned about, never blocked
// (the owner, 2026-11-20): merging two kelas in one room may be meant. Pairwise over every row: fine for a semester's
// few hundred rows.
// A kelas clash needs both classes' programs known and overlapping: with them unknown (Pimpinan can't read the plan or
// kurikulum, or they haven't loaded) a mixed kelas's classes may share no student, so none is claimed. Dosen and room
// clashes need no programs.
// shortcut: programs also come back unknown for a class whose course left the kelas's kurikulum at that semester, or
// whose program has no member In house or on magang now, and those lose their kelas warning; and a student continued
// mid-semester inside one mixed kelas sits in the earlier program's class and the new program's, so two classes with
// disjoint programs can share them. Upgrade to the classes' rosters from the API if either bites.
const sharePrograms = (a: ClashClass, b: ClashClass) => !!a.programs?.length && !!b.programs?.length && a.programs.some((p) => b.programs!.includes(p))

export function findClashes(classes: ClashClass[]): Clash[] {
  const rows = classes.flatMap((c) => c.slots.map((s) => ({ c, s })))
  const side = (r: (typeof rows)[number]): ClashSide => ({ id: r.c.id, title: r.c.title, kelas: r.c.kelas.name, startsAt: r.s.startsAt, endsAt: r.s.endsAt })
  const out: Clash[] = []
  for (const [i, x] of rows.entries()) {
    for (const y of rows.slice(i + 1)) {
      if (x.c.id === y.c.id || x.s.day !== y.s.day || !(x.s.startsAt < y.s.endsAt && y.s.startsAt < x.s.endsAt)) continue
      const at = { day: x.s.day, a: side(x), b: side(y) }
      if (x.c.kelas.id === y.c.kelas.id && sharePrograms(x.c, y.c)) out.push({ kind: 'kelas', who: x.c.kelas.name, ...at })
      for (const l of x.c.lecturers) if (y.c.lecturers.some((m) => m.id === l.id)) out.push({ kind: 'dosen', who: l.name, ...at })
      if (x.s.roomId && x.s.roomId === y.s.roomId) out.push({ kind: 'ruang', who: x.s.room ?? '', ...at })
    }
  }
  return out
}

// The dosen clashes one class gets with the picked dosen, against every other class of the term: warned in the row
// when the dosen is chosen, as the jadwal does (SAK-102); never blocked
export function dosenClashes(term: ClashClass[], id: string, lecturers: ClashClass['lecturers']): Clash[] {
  const self = term.find((c) => c.id === id)
  if (!self) return []
  return findClashes([{ ...self, lecturers }, ...term.filter((c) => c.id !== id)]).filter((c) => c.kind === 'dosen' && (c.a.id === id || c.b.id === id))
}

const CLASH_KIND = { kelas: 'Kelas', dosen: 'Dosen', ruang: 'Ruang' } as const

/** "Dosen Bu Sari: MK101 (FBS2-26A) dan MK201 (FBS2-26B), Senin 08.00–10.00 dan 09.00–11.00" */
export const clashLine = (c: Clash) =>
  `${CLASH_KIND[c.kind]} ${c.who}: ${c.a.title} (${c.a.kelas}) dan ${c.b.title} (${c.b.kelas}), ${typeof c.day === 'string' ? formatHariTanggal(c.day) : DAY_LABELS[c.day]} ${jamRange(c.a.startsAt, c.a.endsAt)} dan ${jamRange(c.b.startsAt, c.b.endsAt)}`

// The hours between SPI's breaks below (the owner, 2026-12-24)
// shortcut: fixed in code, make it a setting if SPI's hours change
export const JAM_KULIAH: readonly { startsAt: string; endsAt: string }[] = [
  { startsAt: '09:00', endsAt: '10:30' },
  { startsAt: '11:00', endsAt: '12:30' },
  { startsAt: '13:30', endsAt: '15:00' },
  { startsAt: '15:30', endsAt: '17:00' },
]

// SPI's fixed breaks, the same every class day, Senin to Sabtu (the owner, 2026-12-24)
// shortcut: fixed in code like JAM_KULIAH, make it a setting if SPI's hours change
export type Istirahat = { name: string; startsAt: string; endsAt: string }
export const JAM_ISTIRAHAT: readonly Istirahat[] = [
  { name: 'Istirahat pagi', startsAt: '10:30', endsAt: '11:00' },
  { name: 'Istirahat pergantian kelas', startsAt: '12:30', endsAt: '13:30' },
  { name: 'Istirahat kelas siang', startsAt: '15:00', endsAt: '15:30' },
]

/** The parts of a class no break covers, in minutes from midnight; none when a break covers it all. */
export function openParts(e: { startsAt: string; endsAt: string }, breaks: readonly Istirahat[]): [number, number][] {
  const end = minutes(e.endsAt)
  let from = minutes(e.startsAt)
  const parts: [number, number][] = []
  for (const b of [...breaks].sort((x, y) => minutes(x.startsAt) - minutes(y.startsAt))) {
    const until = Math.min(end, minutes(b.startsAt))
    if (until > from) parts.push([from, until])
    from = Math.max(from, minutes(b.endsAt))
  }
  if (end > from) parts.push([from, end])
  return parts
}

/** Which of them holds the class's text on the Kalender: the first of an hour or more, else the longest. */
export function textPart(parts: [number, number][]): [number, number] | undefined {
  const length = (p: [number, number]) => p[1] - p[0]
  return parts.find((p) => length(p) >= 60) ?? [...parts].sort((x, y) => length(y) - length(x))[0]
}

// Blocks a time touches; half-open, so a slot ending at 11:00 does not touch 11:00-12:30
export const blocksOverlapped = (s: { startsAt: string; endsAt: string }): number[] =>
  JAM_KULIAH.flatMap((b, i) => (minutes(s.startsAt) < minutes(b.endsAt) && minutes(b.startsAt) < minutes(s.endsAt) ? [i] : []))

// Two blocks only inside a morning or afternoon pair (never across lunch), and only when the next block is free
export const lamaOptions = (block: number, nextFree: boolean): (1 | 2)[] => (nextFree && (block === 0 || block === 2) ? [1, 2] : [1])

/** The jam kuliah block at an index. There are four, so another index is a caller's bug and throws. */
export function jamBlock(block: number): { startsAt: string; endsAt: string } {
  const b = JAM_KULIAH[block]
  if (!b) throw new RangeError(`No jam kuliah block ${block}`)
  return b
}

export const slotFor = (day: number, block: number, lama: 1 | 2) => ({ day, startsAt: jamBlock(block).startsAt, endsAt: jamBlock(block + lama - 1).endsAt })

// True only for what slotFor can build: one block, or a morning/afternoon pair (never across lunch)
export const isBlockSlot = (s: { startsAt: string; endsAt: string }) =>
  JAM_KULIAH.some((_, b) => lamaOptions(b, true).some((l) => { const f = slotFor(1, b, l); return f.startsAt === s.startsAt && f.endsAt === s.endsAt }))

// "08:00" -> "08.00", as the jadwal screens write times
export const jam = (hhmm: string) => hhmm.replace(':', '.')
/** A time range as every screen writes it: 08.00–10.00 */
export const jamRange = (from: string, to: string) => `${jam(from)}–${jam(to)}`

/** How long a choice in Lama is: "1,5 jam", or for two blocks "3,5 jam termasuk istirahat", as it runs through the break between them. */
export const lamaText = (s: { startsAt: string; endsAt: string }, lama: 1 | 2) =>
  `${((minutes(s.endsAt) - minutes(s.startsAt)) / 60).toLocaleString('id-ID')} jam${lama === 2 ? ' termasuk istirahat' : ''}`

/** Minutes from midnight as the jadwal screens write a time: 660 -> "11.00" */
export const jamOf = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}.${String(min % 60).padStart(2, '0')}`

export const cellKey = (day: number, block: number) => `${day}-${block}`

// Where the week grid draws each slot: in every Senin–Sabtu block it overlaps. A slot touching no block (evening,
// the break, Minggu) is listed under the grid instead, so it never vanishes.
export function gridCells<T extends { slots: { day: number; startsAt: string; endsAt: string }[] }>(items: T[]) {
  const cells = new Map<string, { item: T; index: number }[]>()
  const outside: { item: T; index: number }[] = []
  for (const item of items)
    item.slots.forEach((s, index) => {
      const blocks = s.day <= 6 ? blocksOverlapped(s) : []
      if (blocks.length === 0) outside.push({ item, index })
      for (const b of blocks) cells.set(cellKey(s.day, b), [...(cells.get(cellKey(s.day, b)) ?? []), { item, index }])
    })
  return { cells, outside }
}

export type SlotRow = { day: number; startsAt: string; endsAt: string; roomId: string | null }
// A class's whole slot list for PUT /slots with one row added (index null), replaced, or removed (next null)
export function slotsWith(slots: SlotRow[], index: number | null, next: SlotRow | null): SlotRow[] {
  const rows = slots.map(({ day, startsAt, endsAt, roomId }) => ({ day, startsAt, endsAt, roomId }))
  if (index === null) return next ? [...rows, next] : rows
  return next ? rows.map((r, i) => (i === index ? next : r)) : rows.filter((_, i) => i !== index)
}

// A class's slots as the block panel opened (live list only for a class made since), so a refetch can't shift its index or before
export const openedSlots = <T>(opened: Map<string, T[]>, o: { id: string; slots: T[] }) => opened.get(o.id) ?? o.slots

// The clashes of one slot of one class, for its card in the grid and the panel's live line
export const slotClashes = (clashes: Clash[], id: string, s: { day: number; startsAt: string; endsAt: string }) =>
  clashes.filter((c) => c.day === s.day && [c.a, c.b].some((x) => x.id === id && x.startsAt === s.startsAt && x.endsAt === s.endsAt))

/**
 * A room picker's list: the rooms in use (GET /rooms?active=1), plus the rooms this jadwal row or meeting already has that
 * were switched off since, which it keeps (the API refuses only a newly chosen one, ROOM_INACTIVE); those are marked once
 * the active list has loaded (undefined while it loads, so a room is never called switched off for lack of data).
 */
export function pickerRooms(active: { id: string; name: string }[] | undefined, kept: { roomId: string | null; room: string | null }[]): { id: string; name: string; inactive: boolean }[] {
  const out = (active ?? []).map((r) => ({ id: r.id, name: r.name, inactive: false }))
  for (const k of kept) if (k.roomId && !out.some((r) => r.id === k.roomId)) out.push({ id: k.roomId, name: k.room ?? '', inactive: active !== undefined })
  return out
}
