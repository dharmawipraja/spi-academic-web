/*
This oracle owns the promises the week jadwal screens rely on: how `placeInLanes` lays one day's classes side by
side, which warnings `findClashes` gives, where `gridCells` draws each slot, and what `weekError` refuses before
saving. It owns those four functions in `src/lib/schedule.ts`, and checks the value each one returns.

```ts
placeInLanes([a 08:00-10:00, b 09:00-11:00, c 10:00-12:00, d 13:00-14:00]) // → a, b, c in 2 lanes, b apart; d lanes 1
findClashes([X, Y]) // → Kelas, Dosen and Ruang warnings when X and Y share all three at 08-10 and 09-11 Senin
gridCells([{ slots: [Senin 09:00-11:00, Minggu 09:00-10:00] }]) // → cells 1-0 and 1-1; Minggu under the grid
weekError([Senin 08:00-10:00, Senin 09:30-11:00]) // → 'Dua jadwal kelas kuliah ini bertumpuk pada hari yang sama'
weekError([Senin 06:00-08:00, Senin 08:00-10:00]) // → null: the day's edges and touching rows are fine
```

Why do a 08:00-10:00, b 09:00-11:00 and c 10:00-12:00 need only two lanes, and why does d at 13:00 keep the whole
column while 08:00 has a clash? Times are half-open: a ends where c starts, so a and c never run at once and may share
a lane. The lanes are counted per group: classes linked by overlaps, directly or through a chain. A group needs as
many lanes as classes running at its busiest moment, which can be fewer than its size, and a class in no overlap is a
group of one. The same half-open rule decides the clashes, the jam kuliah blocks (09.00-10.30, 11.00-12.30, 13.30-15.00, 15.30-17.00) a slot
is drawn in, and the overlap `weekError` refuses.

The laws. Lanes: for every day's classes, each class gets one lane, two classes that overlap never share one, every
lane is below its lane count, and the lane count is the most classes running at once in the class's group. Clash
warnings: for every pair of slots of two different classes on one day that overlap, exactly one Kelas warning when
they share a kelas and both classes' programs are known and share one, one Dosen warning per dosen they share, one
Ruang warning when they share a roomId (a null or empty one is no room), and nothing else; classes, kelas, dosen and
rooms are told apart by id, never by name; a clash is only warned about, never blocked. Grid: for every
class's slots, each slot is in every Senin to Sabtu block it overlaps, and otherwise once under the grid; never lost,
never twice in one place. weekError: for every class's rows, it refuses a filled row that starts before 06:00 or ends
after 22:00, and two filled rows that overlap on one day, with the API's own message; rows still being typed are
ignored; otherwise null. No throw: on HH:MM slots between 06:00 and 22:00 with the start before the end, all four
return.

When a law breaks, staff see it: two clashing classes drawn on top of each other, a 13:00 class squeezed to half
width, a clash the dashboard never counts, a class missing from the week grid, or a jadwal the API refuses only after
Simpan.

How the oracle knows. Histories are whole-number records (quarter hours from 06:00, a length, and minute offsets that
are often zero, so block edges come up), which `resolve` turns into the HH:MM rows production takes; constructed
histories put every edge above in each campaign. The models read minutes the plan carries and the four blocks written
out again, never production's helpers. Lane assignment is free, so the lanes check accepts any assignment that keeps
the laws. Warning order and which slot is `a` are free, and so is the order inside a grid cell: those checks compare
multisets. Titles and names repeat across ids, as one course taught to two kelas does. The clash finder and weekError
also carry a work bound of 1: an extra pass changes no answer, so the bound is what notices it, and a rewrite that does
more work raises the bound on purpose.

Limits. A class's programs unknown means no kelas clash is claimed: the model follows that rule, not real rosters.
Rows whose end is not after their start are `slotTimeError`'s to refuse and are not generated for `weekError`. When a
row is outside the day and two rows overlap, either message is accepted. The dashboard's count is not checked here.
*/
import fc from 'fast-check'
import { differs, oracleProperty, pass, violation } from '@tanstack/oracles'
import type { Observation, Verdict } from '@tanstack/oracles'
import { findClashes, gridCells, placeInLanes, weekError } from './schedule'
import type { ClashClass } from './schedule'
import { defined } from './test-support'

// ---- Times. A history holds whole numbers; resolve writes them as the zero-padded HH:MM the API sends.

type Time = { q: number; so: number; len: number; eo: number }
type Span = { startsAt: string; endsAt: string }

// Often zero, so slots land on the quarter hours where the blocks and the day's edges are
const offset = fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 14 }))
// q is the quarter hour a slot starts in; len quarters later, plus eo minutes, it ends (capped at the day's end)
const time = (minQ: number, maxQ: number) =>
  fc.record({ q: fc.integer({ min: minQ, max: maxQ }), so: offset, len: fc.integer({ min: 1, max: 24 }), eo: offset })
// Valid slots: 06:00 to 22:00, start before end. Any slot: 00:00 to 23:59, for weekError's range rule.
const VALID = { minQ: 24, maxQ: 87, cap: 22 * 60 }
const ANY = { minQ: 0, maxQ: 94, cap: 23 * 60 + 59 }

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
// The model's own reading of a time, minutes past midnight
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const span = (t: Time, cap: number): Span => {
  const start = t.q * 15 + t.so
  return { startsAt: hhmm(start), endsAt: hhmm(Math.min((t.q + t.len) * 15 + t.eo, cap)) }
}
// A whole-quarter time for the constructed histories, e.g. at('08:00', '10:00')
const at = (from: string, to: string): Time => ({ q: mins(from) / 15, so: 0, len: (mins(to) - mins(from)) / 15, eo: 0 })

// Half-open: a slot ending at 10:00 does not overlap one starting at 10:00
const overlaps = (a: Span, b: Span) => mins(a.startsAt) < mins(b.endsAt) && mins(b.startsAt) < mins(a.endsAt)
const pairs = <T>(xs: readonly T[]) => xs.flatMap((a, i) => xs.slice(i + 1).map((b) => [a, b] as const))

// A production error is an observation, so the check can reject it
function run(observe: (checkpoint: string, value: unknown) => void, checkpoint: string, call: () => unknown) {
  try {
    observe(checkpoint, call())
  } catch (error) {
    observe(checkpoint, { error: String(error) })
  }
}
const seen = (trace: ReadonlyArray<Observation>, checkpoint: string) => trace.find((o) => o.checkpoint === checkpoint)?.value

// ---- Law 1: lanes

const LANES = 'lanes'
type Lane = { i: number; lane: number; lanes: number }

// The group of each class: classes linked by overlaps, directly or through a chain
function groups(items: Span[]): number[] {
  const g = items.map((_, i) => i)
  let merged = true
  while (merged) {
    merged = false
    for (const [i, j] of pairs(items.map((_, k) => k)))
      if (overlaps(defined(items[i]), defined(items[j])) && g[i] !== g[j]) {
        const from = Math.max(defined(g[i]), defined(g[j]))
        const to = Math.min(defined(g[i]), defined(g[j]))
        for (let k = 0; k < g.length; k++) if (g[k] === from) g[k] = to
        merged = true
      }
  }
  return g
}

// Each class's lane count: the most classes of its group running at once. The busiest moment starts some class.
function laneCounts(items: Span[]): number[] {
  const g = groups(items)
  const runningAt = (m: number, group: number) =>
    items.filter((x, k) => g[k] === group && mins(x.startsAt) <= m && m < mins(x.endsAt)).length
  return items.map((_, i) => Math.max(...items.filter((_, k) => g[k] === g[i]).map((x) => runningAt(mins(x.startsAt), defined(g[i])))))
}

const chain = [at('08:00', '10:00'), at('09:00', '11:00'), at('10:00', '12:00'), at('08:00', '09:00'), at('20:00', '21:00'), at('12:00', '13:00')]

oracleProperty<Time[], number[], Span[]>({
  id: 'schedule.lanes',
  law: {
    statement:
      'For every day of classes, placeInLanes gives each class one lane; two classes that overlap (half-open) never share a lane; every lane is below its lane count; and the lane count is the most classes running at once in the class\'s group of classes linked by overlaps, so a class in no overlap gets the full column.',
    authority:
      'src/lib/schedule.ts, the comment above placeInLanes (a clash stays visible side by side; lanes are counted per group of entries that overlap, so a clash at 08:00 does not narrow the 13:00 class); schedule.test.ts "placeInLanes puts overlapping classes side by side, and only those".',
    limits:
      'Which lane a class gets is free; any assignment that keeps the law passes. HH:MM times 06:00 to 22:00, start before end, up to 8 classes of at most 6h14m.',
  },
  owns: ['src/lib/schedule.ts#placeInLanes'],
  histories: {
    arbitrary: fc.array(time(VALID.minQ, VALID.maxQ), { maxLength: 8 }),
    states: ['overlap', 'touching', 'chain', 'lone beside a clash', 'same start', 'starts as a wider group ends'],
    runs: 100,
    fixedSeeds: [1],
    constructed: [
      // a-b-c is a chain of three in two lanes, 08:00-09:00 starts with a, 20:00 is alone, and 12:00 starts as the chain ends
      { name: 'chain', enters: ['overlap', 'touching', 'chain', 'lone beside a clash', 'same start', 'starts as a wider group ends'], build: (): Time[] => chain },
      // A copy of a generated class: overlaps it and starts with it, wherever the base put it
      { name: 'copy', enters: ['overlap', 'same start'], build: ([first, ...rest]): Time[] => (first ? [first, ...rest.slice(0, 6), first] : [at('08:00', '09:00'), at('08:00', '09:00')]) },
    ],
  },
  resolve: (history) => history.map((t) => span(t, VALID.cap)),
  model: (plan) => laneCounts(plan),
  reached: (plan, _trace, expected) => {
    const g = groups(plan)
    const clash = pairs(plan).some(([a, b]) => overlaps(a, b))
    return [
      ...(clash ? ['overlap'] : []),
      ...(pairs(plan).some(([a, b]) => a.endsAt === b.startsAt || b.endsAt === a.startsAt) ? ['touching'] : []),
      ...(plan.some((_, i) => g.filter((x) => x === g[i]).length > defined(expected[i])) ? ['chain'] : []),
      ...(clash && plan.some((a, i) => plan.every((b, j) => i === j || !overlaps(a, b))) ? ['lone beside a clash'] : []),
      ...(pairs(plan).some(([a, b]) => a.startsAt === b.startsAt) ? ['same start'] : []),
      // A group of two or more lanes, and another class starting at the minute its last class ends
      ...(plan.some((_, i) => defined(expected[i]) > 1 && plan.some((b, j) => g[j] !== g[i] && b.startsAt === hhmm(Math.max(...plan.filter((_, k) => g[k] === g[i]).map((x) => mins(x.endsAt))))))
        ? ['starts as a wider group ends']
        : []),
    ]
  },
  driver: (plan, observe) => {
    const items = plan.map((s, i) => ({ ...s, i }))
    run(observe, LANES, () => placeInLanes(items).map((p) => ({ i: p.item.i, lane: p.lane, lanes: p.lanes })))
  },
  check: (plan, observations, expected): Verdict => {
    const got = seen(observations, LANES)
    if (!Array.isArray(got)) return violation(LANES, `placeInLanes returned no lanes: ${JSON.stringify(got)}`, LANES)
    const lanes = got as Lane[]
    const byClass = [...lanes].sort((x, y) => x.i - y.i)
    const shared = pairs(byClass).find(([x, y]) => x.lane === y.lane && overlaps(defined(plan[x.i]), defined(plan[y.i])))
    const outside = lanes.find((x) => !Number.isInteger(x.lane) || x.lane < 0 || x.lane >= x.lanes)
    return (
      differs(LANES, LANES, byClass.map((x) => x.i), plan.map((_, i) => i), 'each class gets exactly one lane') ??
      differs(LANES, LANES, byClass.map((x) => x.lanes), expected, 'the lane count is the most classes running at once in the group') ??
      (shared ? violation(LANES, `classes ${shared[0].i} and ${shared[1].i} overlap but share lane ${shared[0].lane}`, LANES) : undefined) ??
      (outside ? violation(LANES, `class ${outside.i} is in lane ${outside.lane} of ${outside.lanes}`, LANES) : undefined) ??
      pass
    )
  },
  calibrations: [
    { name: 'every class in lane 0', law: LANES, difference: 'share lane', history: { constructed: 'chain' }, corrupt: (trace) => trace.map((o) => ({ ...o, value: (o.value as Lane[]).map((x) => ({ ...x, lane: 0 })) })) },
    { name: 'one lane too many', law: LANES, difference: 'most classes running at once', history: { constructed: 'chain' }, corrupt: (trace) => trace.map((o) => ({ ...o, value: (o.value as Lane[]).map((x) => ({ ...x, lanes: x.lanes + 1 })) })) },
  ],
})

// ---- Law 2: clash warnings

const CLASHES = 'clash warnings'
type Day = number | string
type ClassHistory = {
  title: number
  kelas: number
  lecturers: number[]
  programs: number[] | null
  slots: { day: Day; t: Time; room: number | null }[]
}
// Names repeat across ids, as real ones do (one course taught to two kelas has one title), so a mix-up of name and id
// shows. Room -1 is an empty roomId; room 2 lost its name, as a switched-off room can; room 3 is named like room 0.
const ROOM_NAMES = ['R0', 'R1', null, 'R0']
const roomId = (room: number | null) => (room === null ? null : room === -1 ? '' : `r${room}`)

const classArbitrary = (day: fc.Arbitrary<Day>) =>
  fc.record({
    title: fc.integer({ min: 0, max: 1 }),
    kelas: fc.integer({ min: 0, max: 2 }),
    lecturers: fc.uniqueArray(fc.integer({ min: 0, max: 3 }), { maxLength: 2 }),
    programs: fc.option(fc.uniqueArray(fc.integer({ min: 0, max: 2 }), { maxLength: 2 })),
    slots: fc.array(fc.record({ day, t: time(VALID.minQ, VALID.maxQ), room: fc.option(fc.integer({ min: -1, max: 3 })) }), { maxLength: 3 }),
  })

function toClasses(history: readonly ClassHistory[]): ClashClass[] {
  return history.map((c, i) => ({
    id: `c${i}`,
    title: `MK${c.title}`,
    kelas: { id: `k${c.kelas}`, name: `K${c.kelas % 2}` },
    lecturers: c.lecturers.map((l) => ({ id: `d${l}`, name: `Dosen ${l % 2}` })),
    programs: c.programs?.map((p) => `P${p}`),
    slots: c.slots.map((s) => ({ day: s.day, ...span(s.t, VALID.cap), roomId: roomId(s.room), room: s.room === null || s.room === -1 ? null : defined(ROOM_NAMES[s.room]) })),
  }))
}

type Side = { id: string; title: string; kelas: string; startsAt: string; endsAt: string }
type Warning = { kind: string; who: string; day: Day; a: Side; b: Side }
// A warning as a multiset key: the pair is unordered, so a and b may come either way round
const sideKey = (s: Side | undefined) => (s ? `${s.id}|${s.title}|${s.kelas}|${s.startsAt}-${s.endsAt}` : '(no slot)')
const warningKey = (w: Warning) => `${w.kind}|${w.who}|${JSON.stringify(w.day)}|${[sideKey(w.a), sideKey(w.b)].sort().join(' & ')}`

const known = (c: ClashClass) => !!c.programs?.length
// A null or empty roomId is no room
const sameRoom = (s: { roomId: string | null }, t: { roomId: string | null }) => !!s.roomId && s.roomId === t.roomId
const sharedDosen = (x: ClashClass, y: ClashClass) => x.lecturers.filter((l) => y.lecturers.some((m) => m.id === l.id))
type Row = { c: ClashClass; s: ClashClass['slots'][number] }
// Every pair of slots of two different classes on one day that overlap
const clashingRows = (classes: ClashClass[]) =>
  pairs(classes).flatMap(([x, y]) => x.slots.flatMap((s) => y.slots.flatMap((t) => (s.day === t.day && overlaps(s, t) ? [[{ c: x, s }, { c: y, s: t }] as const] : []))))

function expectedWarnings(classes: ClashClass[]): string[] {
  const side = (r: Row): Side => ({ id: r.c.id, title: r.c.title, kelas: r.c.kelas.name, startsAt: r.s.startsAt, endsAt: r.s.endsAt })
  return clashingRows(classes)
    .flatMap(([x, y]) => {
      const at = { day: x.s.day, a: side(x), b: side(y) }
      const sharedPrograms = known(x.c) && known(y.c) && x.c.programs!.some((p) => y.c.programs!.includes(p))
      return [
        ...(x.c.kelas.id === y.c.kelas.id && sharedPrograms ? [{ kind: 'kelas', who: x.c.kelas.name, ...at }] : []),
        ...sharedDosen(x.c, y.c).map((l) => ({ kind: 'dosen', who: l.name, ...at })),
        ...(sameRoom(x.s, y.s) ? [{ kind: 'ruang', who: x.s.room ?? '', ...at }] : []),
      ]
    })
    .map(warningKey)
    .sort()
}

// Built from whole quarters, so the reach below holds whatever the base adds
const crafted: ClassHistory[] = [
  // X and Y, both titled MK0, share kelas k0 (program 0), dosen 0 and 1, and room r0 at 08-10 and 09-11: four warnings
  { title: 0, kelas: 0, lecturers: [0, 1], programs: [0], slots: [{ day: 1, t: at('08:00', '10:00'), room: 0 }] },
  // Y's own rows overlap at 10-11 (no warning), and its 10-12 in R1 touches X's 08-10
  { title: 0, kelas: 0, lecturers: [0, 1], programs: [0, 1], slots: [{ day: 1, t: at('09:00', '11:00'), room: 0 }, { day: 1, t: at('10:00', '12:00'), room: 1 }] },
  // Z: same kelas, programs unknown, so no kelas warning with X or Y; its dosen 2 is named like X's dosen 0
  { title: 1, kelas: 0, lecturers: [2], programs: null, slots: [{ day: 1, t: at('08:30', '09:30'), room: null }] },
  // W: same kelas, program 2 shared with nobody; no room, like Z, which it overlaps
  { title: 1, kelas: 0, lecturers: [3], programs: [2], slots: [{ day: 1, t: at('08:00', '09:00'), room: null }] },
  // V: X's time and room on Selasa, and on a date
  { title: 1, kelas: 1, lecturers: [0], programs: [0], slots: [{ day: 2, t: at('08:00', '10:00'), room: 0 }, { day: '2026-12-14', t: at('08:00', '10:00'), room: 0 }] },
  // U: kelas k2, named like k0, with X's program 0 at 08:30-09:00 (no kelas warning); W's dosen 3 at 07:00-08:00, listed
  // after W, so the later-listed slot ends where the earlier-listed one starts
  { title: 1, kelas: 2, lecturers: [3], programs: [0], slots: [{ day: 1, t: at('07:00', '08:00'), room: null }, { day: 1, t: at('08:30', '09:00'), room: null }] },
]

// Rooms, on Minggu: an empty roomId on both (08-10, 09-11), none on both (13-15, 14-16), and r0 against r3, both named R0
const rooms: ClassHistory[] = [
  { title: 0, kelas: 0, lecturers: [0], programs: null, slots: [{ day: 7, t: at('08:00', '10:00'), room: -1 }, { day: 7, t: at('13:00', '15:00'), room: null }, { day: 7, t: at('16:00', '17:00'), room: 0 }] },
  { title: 1, kelas: 1, lecturers: [1], programs: null, slots: [{ day: 7, t: at('09:00', '11:00'), room: -1 }, { day: 7, t: at('14:00', '16:00'), room: null }, { day: 7, t: at('16:30', '17:30'), room: 3 }] },
]

const CLASH_STATES = [
  'kelas warning',
  'dosen warning',
  'ruang warning',
  'two dosen on one pair',
  'programs unknown',
  'programs disjoint',
  'touching',
  'touching, later listed first',
  'own rows overlap',
  'same time, other day',
  'same title, two classes',
  'same kelas name, two kelas',
  'same dosen name, two dosen',
] as const
const ROOM_STATES = ['no room on either', 'empty roomId on both', 'same room name, two rooms'] as const

oracleProperty<ClassHistory[], string[], ClashClass[]>({
  id: 'schedule.clashes',
  law: {
    statement:
      'For every pair of slots of two different classes on one day that overlap (half-open), findClashes gives exactly one Kelas warning when they share a kelas and both classes\' programs are known and share one, one Dosen warning per dosen they share, one Ruang warning when they share a roomId (a null or empty roomId is no room), and nothing else. Classes, kelas, dosen and rooms are told apart by id, never by name.',
    authority:
      'src/lib/schedule.ts, the comment above findClashes: the owner\'s decision of 2026-11-20 (only warned about, never blocked) and the programs rule (commits 9562028, cea89e1); schedule.test.ts findClashes tests. Decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11: an empty roomId is no room, as the slot editors already send null for it.',
    limits:
      'Warning order and which slot is a or b are free. Programs unknown (absent or empty) means no kelas warning, by the shortcut above findClashes, not by real rosters. Days 1, 2, 7 and one date; up to 8 classes of 3 slots, from 2 titles, 3 kelas (2 names), 4 dosen (2 names) and 4 rooms (one named like another, one unnamed), plus an empty roomId.',
  },
  owns: ['src/lib/schedule.ts#findClashes'],
  // Its loop bound is speed only: one more pass changes no warning, so the work it does is part of the law
  work: { ratio: 1 },
  histories: {
    arbitrary: fc.array(classArbitrary(fc.constantFrom<Day>(1, 2, 7, '2026-12-14')), { maxLength: 8 }),
    states: [...CLASH_STATES, ...ROOM_STATES],
    runs: 100,
    fixedSeeds: [1],
    constructed: [
      { name: 'crafted', enters: CLASH_STATES, build: (base): ClassHistory[] => [...crafted, ...base.slice(0, 2)] },
      { name: 'rooms', enters: ROOM_STATES, build: (base): ClassHistory[] => [...rooms, ...base.slice(0, 6)] },
    ],
  },
  resolve: toClasses,
  model: (plan) => expectedWarnings(plan),
  reached: (plan, _trace, expected) => {
    const rows = clashingRows(plan)
    const sameKelas = rows.filter(([x, y]) => x.c.kelas.id === y.c.kelas.id)
    const slotPairs = pairs(plan).flatMap(([x, y]) => x.slots.flatMap((s) => y.slots.map((t) => [s, t] as const)))
    const bothKnownShared = (x: ClashClass, y: ClashClass) => known(x) && known(y) && x.programs!.some((p) => y.programs!.includes(p))
    return [
      ...['kelas', 'dosen', 'ruang'].filter((k) => expected.some((w) => w.startsWith(`${k}|`))).map((k) => `${k} warning`),
      ...(rows.some(([x, y]) => sharedDosen(x.c, y.c).length > 1) ? ['two dosen on one pair'] : []),
      ...(sameKelas.some(([x, y]) => !known(x.c) || !known(y.c)) ? ['programs unknown'] : []),
      ...(sameKelas.some(([x, y]) => known(x.c) && known(y.c) && !bothKnownShared(x.c, y.c)) ? ['programs disjoint'] : []),
      ...(slotPairs.some(([s, t]) => s.day === t.day && (s.endsAt === t.startsAt || t.endsAt === s.startsAt)) ? ['touching'] : []),
      ...(slotPairs.some(([s, t]) => s.day === t.day && t.endsAt === s.startsAt) ? ['touching, later listed first'] : []),
      ...(plan.some((c) => pairs(c.slots).some(([s, t]) => s.day === t.day && overlaps(s, t))) ? ['own rows overlap'] : []),
      ...(slotPairs.some(([s, t]) => s.day !== t.day && s.startsAt === t.startsAt && sameRoom(s, t)) ? ['same time, other day'] : []),
      // The name states need a pair a name mix-up would change: a shared dosen, the programs a kelas warning needs, a room
      ...(rows.some(([x, y]) => x.c.title === y.c.title && sharedDosen(x.c, y.c).length > 0) ? ['same title, two classes'] : []),
      ...(rows.some(([x, y]) => x.c.kelas.id !== y.c.kelas.id && x.c.kelas.name === y.c.kelas.name && bothKnownShared(x.c, y.c)) ? ['same kelas name, two kelas'] : []),
      ...(rows.some(([x, y]) => x.c.lecturers.some((l) => y.c.lecturers.some((m) => m.id !== l.id && m.name === l.name))) ? ['same dosen name, two dosen'] : []),
      ...(rows.some(([x, y]) => x.s.roomId === null && y.s.roomId === null) ? ['no room on either'] : []),
      ...(rows.some(([x, y]) => x.s.roomId === '' && y.s.roomId === '') ? ['empty roomId on both'] : []),
      ...(rows.some(([x, y]) => !!x.s.room && x.s.room === y.s.room && x.s.roomId !== y.s.roomId) ? ['same room name, two rooms'] : []),
    ]
  },
  driver: (plan, observe) => run(observe, CLASHES, () => findClashes(plan)),
  check: (_plan, observations, expected): Verdict => {
    const got = seen(observations, CLASHES)
    if (!Array.isArray(got)) return violation(CLASHES, `findClashes returned no list: ${JSON.stringify(got)}`, CLASHES)
    return differs(CLASHES, CLASHES, (got as Warning[]).map(warningKey).sort(), expected, 'the warnings differ from the overlapping pairs\' shared kelas, dosen and rooms') ?? pass
  },
  calibrations: [
    { name: 'one warning dropped', law: CLASHES, history: { constructed: 'crafted' }, corrupt: (trace) => trace.map((o) => ({ ...o, value: (o.value as Warning[]).slice(1) })) },
    {
      name: 'a kelas warning for programs unknown',
      law: CLASHES,
      history: { constructed: 'crafted' },
      // X against Z: same kelas, Z's programs unknown
      corrupt: (trace, plan) => {
        const [x, z] = [defined(plan[0]), defined(plan[2])]
        const side = (c: ClashClass): Side => {
          const first = defined(c.slots[0])
          return { id: c.id, title: c.title, kelas: c.kelas.name, startsAt: first.startsAt, endsAt: first.endsAt }
        }
        return trace.map((o) => ({ ...o, value: [...(o.value as Warning[]), { kind: 'kelas', who: x.kelas.name, day: 1, a: side(x), b: side(z) }] }))
      },
    },
    {
      name: 'a Ruang warning for an empty roomId',
      law: CLASHES,
      history: { constructed: 'rooms' },
      corrupt: (trace, plan) => {
        const side = (c: ClashClass): Side => {
          const first = defined(c.slots[0])
          return { id: c.id, title: c.title, kelas: c.kelas.name, startsAt: first.startsAt, endsAt: first.endsAt }
        }
        return trace.map((o) => ({ ...o, value: [...(o.value as Warning[]), { kind: 'ruang', who: '', day: 7, a: side(defined(plan[0])), b: side(defined(plan[1])) }] }))
      },
    },
  ],
})

// ---- Law 3: grid

const GRID = 'grid'
type GridClass = { slots: { day: number; startsAt: string; endsAt: string }[] }
type GridView = { cells: Record<string, string[]>; outside: string[] }
// The jam kuliah, written out again: 09.00-10.30, 11.00-12.30, 13.30-15.00, 15.30-17.00
const BLOCKS: [number, number][] = [[540, 630], [660, 750], [810, 900], [930, 1020]]
const blocksOf = (s: GridClass['slots'][number]) =>
  s.day >= 1 && s.day <= 6 ? BLOCKS.flatMap(([from, to], b) => (mins(s.startsAt) < to && from < mins(s.endsAt) ? [b] : [])) : []
const sorted = (view: GridView): GridView => ({
  cells: Object.fromEntries(Object.entries(view.cells).map(([k, v]) => [k, [...v].sort()])),
  outside: [...view.outside].sort(),
})

function expectedGrid(plan: GridClass[]): GridView {
  const view: GridView = { cells: {}, outside: [] }
  plan.forEach((c, i) =>
    c.slots.forEach((s, index) => {
      const blocks = blocksOf(s)
      if (!blocks.length) view.outside.push(`${i}:${index}`)
      for (const b of blocks) (view.cells[`${s.day}-${b}`] ??= []).push(`${i}:${index}`)
    }),
  )
  return sorted(view)
}

type GridHistory = { slots: { day: number; t: Time }[] }[]
const gridCrafted: GridHistory = [
  // two blocks; spanning the break (blocks 1 and 2), sharing block 1 with the first; the break alone
  { slots: [{ day: 1, t: at('09:00', '12:00') }, { day: 1, t: at('11:00', '14:00') }, { day: 3, t: at('12:30', '13:30') }] },
  // Minggu in block time; Sabtu evening; Selasa 07:00-09:00, which only touches 09:00
  { slots: [{ day: 7, t: at('09:00', '10:00') }, { day: 6, t: at('17:00', '19:00') }, { day: 2, t: at('07:00', '09:00') }] },
]

oracleProperty<GridHistory, GridView, GridClass[]>({
  id: 'schedule.grid',
  law: {
    statement:
      'For every class\'s slots, gridCells puts each slot in every Senin to Sabtu jam kuliah block (09.00-10.30, 11.00-12.30, 13.30-15.00, 15.30-17.00) it overlaps (half-open), and a slot that overlaps none, or is on Minggu, once under the grid; no slot is lost or listed twice in one place.',
    authority:
      'src/lib/schedule.ts, the comments above gridCells (a slot touching no block is listed under the grid so it never vanishes) and blocksOverlapped (half-open), and JAM_KULIAH (the owner, 2026-12-24).',
    limits: 'The order inside a cell and under the grid is free. Up to 6 classes of 3 slots, HH:MM 06:00 to 22:00.',
  },
  owns: ['src/lib/schedule.ts#gridCells'],
  histories: {
    arbitrary: fc.array(fc.record({ slots: fc.array(fc.record({ day: fc.integer({ min: 1, max: 7 }), t: time(VALID.minQ, VALID.maxQ) }), { maxLength: 3 }) }), { maxLength: 6 }),
    states: ['two blocks', 'across the break', 'break only', 'Minggu in block time', 'evening', 'touches a block', 'two slots in one cell'],
    runs: 100,
    fixedSeeds: [1],
    constructed: [
      {
        name: 'crafted',
        enters: ['two blocks', 'across the break', 'break only', 'Minggu in block time', 'evening', 'touches a block', 'two slots in one cell'],
        build: (base): GridHistory => [...gridCrafted, ...base.slice(0, 3)],
      },
    ],
  },
  resolve: (history) => history.map((c) => ({ slots: c.slots.map((s) => ({ day: s.day, ...span(s.t, VALID.cap) })) })),
  model: expectedGrid,
  reached: (plan) => {
    const slots = plan.flatMap((c) => c.slots)
    const edges = BLOCKS.flat()
    const weekday = (s: GridClass['slots'][number]) => s.day <= 6
    return [
      ...(slots.some((s) => blocksOf(s).length > 1) ? ['two blocks'] : []),
      ...(slots.some((s) => blocksOf(s).includes(1) && blocksOf(s).includes(2)) ? ['across the break'] : []),
      ...(slots.some((s) => weekday(s) && mins(s.startsAt) >= 750 && mins(s.endsAt) <= 810) ? ['break only'] : []),
      ...(slots.some((s) => s.day === 7 && blocksOf({ ...s, day: 1 }).length > 0) ? ['Minggu in block time'] : []),
      ...(slots.some((s) => weekday(s) && mins(s.startsAt) >= 17 * 60) ? ['evening'] : []),
      ...(slots.some((s) => weekday(s) && (edges.includes(mins(s.startsAt)) || edges.includes(mins(s.endsAt)))) ? ['touches a block'] : []),
      ...(plan.some((c) => pairs(c.slots).some(([s, t]) => s.day === t.day && blocksOf(s).some((b) => blocksOf(t).includes(b)))) ? ['two slots in one cell'] : []),
    ]
  },
  driver: (plan, observe) =>
    run(observe, GRID, () => {
      const { cells, outside } = gridCells(plan)
      const name = (e: { item: GridClass; index: number }) => `${plan.indexOf(e.item)}:${e.index}`
      return { cells: Object.fromEntries([...cells].map(([k, v]) => [k, v.map(name)])), outside: outside.map(name) }
    }),
  check: (_plan, observations, expected): Verdict => {
    const got = seen(observations, GRID) as GridView | { error: string } | undefined
    if (!got || !('cells' in got)) return violation(GRID, `gridCells returned no grid: ${JSON.stringify(got)}`, GRID)
    return differs(GRID, GRID, sorted(got), expected, 'a slot is drawn in the wrong place, lost, or listed twice') ?? pass
  },
  calibrations: [
    { name: 'a slot listed twice', law: GRID, history: { constructed: 'crafted' }, corrupt: (trace) => trace.map((o) => { const v = o.value as GridView; return { ...o, value: { ...v, outside: [...v.outside, v.outside[0]] } } }) },
    { name: 'Minggu drawn in a cell', law: GRID, history: { constructed: 'crafted' }, corrupt: (trace) => trace.map((o) => { const v = o.value as GridView; return { ...o, value: { cells: { ...v.cells, '7-0': ['1:0'] }, outside: v.outside.filter((x) => x !== '1:0') } } }) },
  ],
})

// ---- Law 4: weekError

const WEEK = 'weekError'
// The API's ClassWeek messages (academic-api src/modules/offerings/service.ts)
const RANGE = 'Jadwal harus di antara jam 06.00 dan 22.00'
const OVERLAP = 'Dua jadwal kelas kuliah ini bertumpuk pada hari yang sama'
type WeekRow = { day: number; startsAt: string; endsAt: string }
// typing 0: start still empty, 1: end still empty, 2: both, otherwise filled
type WeekHistory = { day: number; t: Time; typing: number }[]

function allowedWeekError(rows: WeekRow[]): (string | null)[] {
  const filled = rows.filter((r) => r.startsAt !== '' && r.endsAt !== '')
  const outsideDay = filled.some((r) => mins(r.startsAt) < 6 * 60 || mins(r.endsAt) > 22 * 60)
  const overlap = pairs(filled).some(([a, b]) => a.day === b.day && overlaps(a, b))
  // Both broken: either message is the API's answer too
  return [...(outsideDay ? [RANGE] : []), ...(overlap ? [OVERLAP] : []), ...(!outsideDay && !overlap ? [null] : [])]
}

const weekRow = (day: number, from: string, to: string, typing = 9) => ({ day, t: at(from, to), typing })
const edges: WeekHistory = [weekRow(1, '06:00', '08:00'), weekRow(1, '20:00', '22:00'), weekRow(1, '08:00', '10:00'), weekRow(2, '06:00', '08:00'), weekRow(1, '07:00', '09:00', 1), weekRow(4, '10:00', '12:00'), weekRow(4, '08:00', '10:00')]
// A base row inside the day, filled or not: with it, two overlapping rows owe the overlap message, not the range one
const insideDay = (r: WeekHistory[number]) => {
  const s = span(r.t, ANY.cap)
  return mins(s.startsAt) >= 6 * 60 && mins(s.endsAt) <= 22 * 60
}
const refusals: WeekHistory = [weekRow(1, '05:45', '07:00'), weekRow(1, '06:30', '08:00'), weekRow(3, '21:00', '22:15')]

oracleProperty<WeekHistory, (string | null)[], WeekRow[]>({
  id: 'schedule.weekError',
  law: {
    statement:
      'For every class\'s jadwal rows, weekError refuses a filled row that starts before 06:00 or ends after 22:00 with "Jadwal harus di antara jam 06.00 dan 22.00", and two filled rows that overlap (half-open) on one day with "Dua jadwal kelas kuliah ini bertumpuk pada hari yang sama"; rows with a time still empty are ignored; otherwise it returns null.',
    authority:
      'src/lib/schedule.ts, the comment above weekError (the same rules as the API\'s ClassWeek, said before saving); academic-api src/modules/offerings/service.ts ClassWeek, lines 69-71. Decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11: the API\'s exact messages, either one when both rules break (the API reports both), and rows whose end is not after their start left to slotTimeError.',
    limits:
      'Filled rows have the end after the start: the others are slotTimeError\'s to refuse. When a row is outside the day and two rows overlap, either message passes. Up to 8 rows, times 00:00 to 23:59.',
  },
  owns: ['src/lib/schedule.ts#weekError'],
  // Each pair of rows is compared once: comparing it twice gives the same answer for twice the work
  work: { ratio: 1 },
  histories: {
    arbitrary: fc.array(fc.record({ day: fc.integer({ min: 1, max: 7 }), t: time(ANY.minQ, ANY.maxQ), typing: fc.integer({ min: 0, max: 9 }) }), { maxLength: 8 }),
    states: ['before 06:00', 'after 22:00', 'starts at 06:00', 'ends at 22:00', 'overlap', 'overlap inside the day', 'touching', 'touching, later listed first', 'same time, other day', 'a row being typed', 'typing outside the day', 'both refusals'],
    runs: 100,
    fixedSeeds: [1],
    constructed: [
      { name: 'edges', enters: ['starts at 06:00', 'ends at 22:00', 'touching', 'touching, later listed first', 'same time, other day', 'a row being typed'], build: (): WeekHistory => edges },
      { name: 'refusals', enters: ['before 06:00', 'after 22:00', 'overlap', 'both refusals'], build: (base): WeekHistory => [...refusals, ...base.slice(0, 5)] },
      { name: 'overlap inside the day', enters: ['overlap', 'overlap inside the day'], build: (base): WeekHistory => [weekRow(1, '08:00', '10:00'), weekRow(1, '09:00', '11:00'), ...base.filter(insideDay).slice(0, 6)] },
      // 05:00 typed with no end yet, and 23:00 typed with no start yet: still ignored
      { name: 'typing outside the day', enters: ['a row being typed', 'typing outside the day'], build: (base): WeekHistory => [weekRow(5, '05:00', '07:00', 1), weekRow(5, '21:00', '23:00', 0), ...base.filter(insideDay).slice(0, 6)] },
    ],
  },
  resolve: (history) =>
    history.map((r) => {
      const s = span(r.t, ANY.cap)
      return { day: r.day, startsAt: r.typing === 0 || r.typing === 2 ? '' : s.startsAt, endsAt: r.typing === 1 || r.typing === 2 ? '' : s.endsAt }
    }),
  model: allowedWeekError,
  reached: (plan, _trace, expected) => {
    const filled = plan.filter((r) => r.startsAt !== '' && r.endsAt !== '')
    return [
      ...(filled.some((r) => mins(r.startsAt) < 6 * 60) ? ['before 06:00'] : []),
      ...(filled.some((r) => mins(r.endsAt) > 22 * 60) ? ['after 22:00'] : []),
      ...(filled.some((r) => r.startsAt === '06:00') ? ['starts at 06:00'] : []),
      ...(filled.some((r) => r.endsAt === '22:00') ? ['ends at 22:00'] : []),
      ...(expected.includes(OVERLAP) ? ['overlap'] : []),
      ...(expected.length === 1 && expected[0] === OVERLAP ? ['overlap inside the day'] : []),
      ...(pairs(filled).some(([a, b]) => a.day === b.day && (a.endsAt === b.startsAt || b.endsAt === a.startsAt)) ? ['touching'] : []),
      ...(pairs(filled).some(([a, b]) => a.day === b.day && b.endsAt === a.startsAt) ? ['touching, later listed first'] : []),
      ...(pairs(filled).some(([a, b]) => a.day !== b.day && a.startsAt === b.startsAt) ? ['same time, other day'] : []),
      ...(plan.some((r) => r.startsAt === '' || r.endsAt === '') ? ['a row being typed'] : []),
      ...(plan.some((r) => (r.endsAt === '' && r.startsAt !== '' && mins(r.startsAt) < 6 * 60) || (r.startsAt === '' && r.endsAt !== '' && mins(r.endsAt) > 22 * 60)) ? ['typing outside the day'] : []),
      ...(expected.length === 2 ? ['both refusals'] : []),
    ]
  },
  driver: (plan, observe) => run(observe, WEEK, () => weekError(plan)),
  check: (_plan, observations, expected): Verdict => {
    const got = seen(observations, WEEK)
    return expected.includes(got as string | null) ? pass : violation(WEEK, `weekError gave ${JSON.stringify(got)}, owed one of ${JSON.stringify(expected)}`, WEEK, { actual: got, expected })
  },
  calibrations: [
    { name: 'refusals let through', law: WEEK, history: { constructed: 'refusals' }, corrupt: (trace) => trace.map((o) => ({ ...o, value: null })) },
    { name: 'edges refused', law: WEEK, history: { constructed: 'edges' }, corrupt: (trace) => trace.map((o) => ({ ...o, value: RANGE })) },
  ],
})

// ---- Law 5: no throw

const RETURNS = 'no throw'
const CALLS = ['placeInLanes', 'findClashes', 'gridCells', 'weekError'] as const
type WeekClass = Omit<ClashClass, 'slots'> & { slots: (ClashClass['slots'][number] & { day: number })[] }
const busy: ClassHistory[] = [0, 1, 2].map((k) => ({ title: k % 2, kelas: k, lecturers: [k], programs: [k], slots: [{ day: 1, t: at('08:00', '10:00'), room: k }] }))

oracleProperty<ClassHistory[], Record<string, string>, WeekClass[]>({
  id: 'schedule.noThrow',
  law: {
    statement: 'For every set of classes whose slots are HH:MM times between 06:00 and 22:00 with the start before the end, placeInLanes, findClashes, gridCells and weekError each return without throwing.',
    authority: 'Decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11: the jadwal helpers return on every valid slot; the API keeps every stored slot within those rules (academic-api src/modules/offerings/service.ts ClassWeek).',
    limits: 'Slots outside 06:00-22:00 or ending before they start are refused before they reach these helpers, and are not generated. Weekday numbers only.',
  },
  owns: ['src/lib/schedule.ts#placeInLanes', 'src/lib/schedule.ts#findClashes', 'src/lib/schedule.ts#gridCells', 'src/lib/schedule.ts#weekError'],
  histories: {
    arbitrary: fc.array(classArbitrary(fc.integer({ min: 1, max: 7 })), { maxLength: 8 }),
    states: ['no rows', 'busy day'],
    runs: 100,
    fixedSeeds: [1],
    constructed: [
      { name: 'no rows', enters: ['no rows'], build: (): ClassHistory[] => [] },
      { name: 'busy day', enters: ['busy day'], build: (base): ClassHistory[] => [...busy, ...base.slice(0, 5)] },
    ],
  },
  resolve: (history) => toClasses(history) as WeekClass[],
  model: () => Object.fromEntries(CALLS.map((c) => [c, 'returned'])),
  reached: (plan) => {
    const slots = plan.flatMap((c) => c.slots)
    return [...(slots.length === 0 ? ['no rows'] : []), ...([1, 2, 3, 4, 5, 6, 7].some((d) => slots.filter((s) => s.day === d).length >= 3) ? ['busy day'] : [])]
  },
  driver: (plan, observe) => {
    const returned = (call: () => unknown) => () => {
      call()
      return 'returned'
    }
    run(observe, 'placeInLanes', returned(() => placeInLanes(plan.flatMap((c) => c.slots))))
    run(observe, 'findClashes', returned(() => findClashes(plan)))
    run(observe, 'gridCells', returned(() => gridCells(plan)))
    run(observe, 'weekError', returned(() => plan.map((c) => weekError(c.slots))))
  },
  check: (_plan, observations, expected): Verdict =>
    differs(RETURNS, RETURNS, Object.fromEntries(observations.map((o) => [o.checkpoint, o.value])), expected, 'a helper threw on valid slots') ?? pass,
  calibrations: [
    {
      name: 'findClashes throws',
      law: RETURNS,
      history: { constructed: 'busy day' },
      driver: (_plan, observe) => {
        for (const c of CALLS) observe(c, c === 'findClashes' ? { error: 'TypeError: x is undefined' } : 'returned')
      },
    },
  ],
})
