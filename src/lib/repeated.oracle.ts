/*
This oracle owns the marks beside a student's mata kuliah on the nilai card: for every attempt that doesn't count, what
the mark tells about the attempt that does. It owns `src/lib/nilai.ts#repeatedIds`, checked on the mark each row gets.

```ts
repeatedIds([{ courses: [{ code: 'X1', counts: false, final: 40 }] }, { courses: [{ code: 'X1', counts: true, final: 80 }] }])
  // → the first attempt 'diulang'
repeatedIds([{ courses: [{ code: 'X1', counts: true, final: 80 }] }, { courses: [{ code: 'X1', counts: false, final: null }] }])
  // → the newer attempt 'sudah lulus sebelumnya'
// the same, when the attempt that counts is 0 or unfinished
  // → the newer attempt 'nilai sebelumnya dihitung'
```

Why can a newer attempt point back at one that didn't pass? The API counts the latest attempt at a course, except that an
attempt with no nilai at all doesn't replace a passed one. A course passed once (80), retaken and given a 0, then added a
third time with no nilai yet: the 0 counts, since it has a nilai, and the third attempt points back at it. Saying "sudah
lulus sebelumnya" there would tell staff the course is done while syarat lulus lists it as not passed.

Two parts decide a mark: where the attempt that counts sits in the list (the API lists attempts by semester, then course,
then when the row was made), and whether that attempt passed (its final above 0).

The laws. Every mark: for every list of a person's attempts with one counting attempt per course (the API's rule picks
it; the laws don't depend on which), the counting attempt has no mark and every other attempt has one. Diulang: an attempt whose course's counting attempt
comes later in the list is marked "diulang". Earlier attempt: an attempt whose course's counting attempt comes earlier
is marked "sudah lulus sebelumnya" when that attempt passed, and "nilai sebelumnya dihitung" when it didn't. Authority:
ARCHITECTURE.md ("a newer row of a course with no nilai at all doesn't replace a passed one", the nilai card's
`counts`); `StudentCourseNilai.counts`, "the attempt Luluskan reads"; Lulus needs a final above 0. Decision by
dharmawipraja (GitHub dharmawipraja), 2026-12-11: these three, and "sudah lulus sebelumnya" only when the attempt that
counts passed; the same day, the laws hold for every list with one counting attempt per course, not only the ones the
API's rule gives (a tie in when two rows were made can let it count either).

How the oracle knows. A history is up to six attempts at two courses over three semesters, each with no nilai, an
unfinished nilai, a 0, a pass or a pass of 0,01, and for each course which attempt counts: one of them, or the one the
API's rule picks (latestCourseNilai: the latest semester, then the later program, then the newest row, an attempt with no
nilai at all giving way to a pass). `resolve` lists them in the API's order. Several attempts at one course in one
semester stand for as many program entries, which the API allows one each, the later made standing for the later
program; the grammar doesn't bound them. The
model reads each attempt's course, its place and the counting attempt's final; the driver records the mark of every row,
null for none.

Limits. `counts` comes from the documented rule, not from the API itself, which needs its database. Course codes are
unique, as `courses.code` is.
*/
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import type { Observation, Verdict } from '@tanstack/oracles'
import { repeatedIds } from './nilai'
import { defined } from './test-support'

const DECISION = 'Decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11.'
const AUTHORITY = `ARCHITECTURE.md: a newer row of a course with no nilai at all doesn't replace a passed one; StudentCourseNilai.counts, the attempt Luluskan reads; Lulus needs a final above 0. ${DECISION}`

// kind 0: no nilai at all, 1: some nilai, final missing, 2: final 0, 3 and 4: passed (4 just above 0)
const FINALS = [null, null, 0, 72.5, 0.01] as const
const PASSED = 3
const attempt = fc.record({ term: fc.integer({ min: 0, max: 2 }), course: fc.integer({ min: 0, max: 1 }), kind: fc.integer({ min: 0, max: 4 }) })
// pick: -1 the API's rule, else the attempt of that course that counts (by when it was made, modulo their number)
const history = fc.record({ attempts: fc.array(attempt, { maxLength: 6 }), picks: fc.tuple(fc.integer({ min: -1, max: 5 }), fc.integer({ min: -1, max: 5 })) })
type Attempt = { term: number; course: number; kind: number }
type History = { attempts: Attempt[]; picks: [number, number] }
type Row = { enrollmentId: string; code: string; counts: boolean; final: number | null; term: number; kind: number }
type Card = { terms: { courses: Row[] }[]; rows: Row[] }

/** The API's list: by semester, then course, then when the row was made; one attempt per course counts, the picked one or the API's */
function resolve({ attempts, picks }: History): Card {
  const made = attempts.map((a, i) => ({ ...a, made: i }))
  const listed = made.toSorted((a, b) => a.term - b.term || a.course - b.course || a.made - b.made)
  const counting = new Set<number>()
  for (const course of [0, 1] as const) {
    const of = made.filter((a) => a.course === course)
    const passedOnce = of.some((a) => a.kind >= PASSED)
    // The latest counts, but an attempt with no nilai at all doesn't replace a passed one
    const best = picks[course] >= 0 && of.length > 0 ? of[picks[course] % of.length]
      : of.toSorted((a, b) => Number(passedOnce && a.kind === 0) - Number(passedOnce && b.kind === 0) || b.term - a.term || b.made - a.made)[0]
    if (best) counting.add(best.made)
  }
  const rows = listed.map((a) => ({ enrollmentId: `r${a.made}`, code: `X${a.course}`, counts: counting.has(a.made), final: defined(FINALS[a.kind]), term: a.term, kind: a.kind }))
  const terms = [0, 1, 2].map((t) => ({ courses: rows.filter((r) => r.term === t) })).filter((t) => t.courses.length > 0)
  return { terms, rows }
}

type Marks = Record<string, string | null>
function expectedMarks(card: Card): Marks {
  return Object.fromEntries(card.rows.map((r, i) => {
    if (r.counts) return [r.enrollmentId, null]
    const at = card.rows.findIndex((c) => c.counts && c.code === r.code)
    if (at > i) return [r.enrollmentId, 'diulang']
    const counted = defined(card.rows[at])
    return [r.enrollmentId, counted.final !== null && counted.final > 0 ? 'sudah lulus sebelumnya' : 'nilai sebelumnya dihitung']
  }))
}

function states(card: Card): string[] {
  const out = new Set<string>()
  const marks = expectedMarks(card)
  for (const r of card.rows) {
    const m = marks[r.enrollmentId]
    out.add(m === null ? 'counts' : m === 'diulang' ? 'diulang' : m === 'sudah lulus sebelumnya' ? 'passed before' : 'earlier counts, not passed')
  }
  if (card.terms.some((t) => new Set(t.courses.map((c) => c.code)).size < t.courses.length)) out.add('two attempts in one semester')
  // The shape only a pick (or a tie in the API) gives: a counted row listed before a later attempt that has a nilai
  if (card.rows.some((r, i) => !r.counts && r.kind > 0 && card.rows.findIndex((c) => c.counts && c.code === r.code) < i)) out.add('counted before a later nilai')
  return [...out]
}

const seen = (trace: ReadonlyArray<Observation>) => trace.find((o) => o.checkpoint === 'marks')?.value
function drive(card: Card, observe: (checkpoint: string, value: unknown) => void) {
  try {
    // Only the fields the API sends
    const marks = repeatedIds(card.terms.map((t) => ({ courses: t.courses.map(({ enrollmentId, code, counts, final }) => ({ enrollmentId, code, counts, final })) })))
    observe('marks', Object.fromEntries(card.rows.map((r) => [r.enrollmentId, marks.get(r.enrollmentId) ?? null])))
  } catch (error) {
    observe('marks', { error: String(error) })
  }
}

const STATES = ['counts', 'diulang', 'passed before', 'earlier counts, not passed', 'two attempts in one semester', 'counted before a later nilai'] as const
const constructed = [
  // Failed, then passed: the first is diulang
  { name: 'retaken', enters: ['diulang', 'counts'], build: (): History => ({ attempts: [{ term: 0, course: 0, kind: 2 }, { term: 1, course: 0, kind: 3 }], picks: [-1, -1] }) },
  // Passed, then joined again with no nilai yet: the pass still counts
  { name: 'passed then empty', enters: ['passed before', 'counts'], build: (): History => ({ attempts: [{ term: 0, course: 0, kind: 3 }, { term: 1, course: 0, kind: 0 }], picks: [-1, -1] }) },
  // A pass of 0,01 is a pass
  { name: 'barely passed then empty', enters: ['passed before'], build: (): History => ({ attempts: [{ term: 1, course: 1, kind: 4 }, { term: 2, course: 1, kind: 0 }], picks: [-1, -1] }) },
  // Passed, retaken and given a 0, then joined a third time: the 0 counts
  { name: 'retake failed then empty', enters: ['diulang', 'earlier counts, not passed'], build: (): History => ({ attempts: [{ term: 0, course: 1, kind: 3 }, { term: 1, course: 1, kind: 2 }, { term: 2, course: 1, kind: 0 }], picks: [-1, -1] }) },
  // The same, with the retake unfinished, beside another course
  { name: 'retake unfinished', enters: ['earlier counts, not passed'], build: (): History => ({ attempts: [{ term: 0, course: 0, kind: 4 }, { term: 0, course: 1, kind: 1 }, { term: 1, course: 0, kind: 1 }, { term: 2, course: 0, kind: 0 }], picks: [-1, -1] }) },
  // The pass counts though a 0 came after it: the 0 points back at a pass
  { name: 'pass counts before a 0', enters: ['counted before a later nilai', 'passed before'], build: (): History => ({ attempts: [{ term: 0, course: 0, kind: 3 }, { term: 1, course: 0, kind: 2 }], picks: [0, -1] }) },
  // The 0 counts though a pass came after it: the pass points back at a 0
  { name: 'a 0 counts before a pass', enters: ['counted before a later nilai', 'earlier counts, not passed'], build: (): History => ({ attempts: [{ term: 1, course: 1, kind: 2 }, { term: 2, course: 1, kind: 4 }], picks: [-1, 0] }) },
  // Two programs' rows of one course in one semester: the older row is diulang when the newer one counts
  { name: 'same semester', enters: ['two attempts in one semester', 'diulang'], build: (): History => ({ attempts: [{ term: 1, course: 0, kind: 1 }, { term: 1, course: 0, kind: 3 }], picks: [-1, -1] }) },
]

const shared = {
  histories: { arbitrary: history, states: [...STATES], runs: 200, fixedSeeds: [1], constructed },
  resolve,
  model: expectedMarks,
  reached: states,
  driver: drive,
}
const marksOf = (trace: ReadonlyArray<Observation>) => (seen(trace) ?? {}) as Marks

const EVERY_MARK = 'every mark'
oracleProperty<History, Marks, Card>({
  ...shared,
  id: 'repeated.everyMark',
  owns: ['src/lib/nilai.ts#repeatedIds'],
  law: { statement: 'For every list of a person\'s attempts with one counting attempt per course, the counting attempt has no mark and every other attempt has one.', authority: AUTHORITY, limits: 'Up to six attempts at two courses over three semesters; the counting attempt is any one of its course, or the one the API\'s SQL picks; course codes are unique.' },
  check: (card, trace, expected): Verdict => {
    const got = marksOf(trace)
    const has = (m: Marks) => Object.fromEntries(card.rows.map((r) => [r.enrollmentId, m[r.enrollmentId] !== null && m[r.enrollmentId] !== undefined]))
    return differs('marks', EVERY_MARK, has(got), has(expected), 'a counting attempt is marked, or another attempt is not') ?? pass
  },
  calibrations: [{ name: 'the counting attempt marked', law: EVERY_MARK, history: { constructed: 'retaken' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'marks' ? { ...o, value: { r0: 'diulang', r1: 'diulang' } } : o)) }],
})

const DIULANG = 'diulang'
oracleProperty<History, Marks, Card>({
  ...shared,
  id: 'repeated.diulang',
  owns: ['src/lib/nilai.ts#repeatedIds'],
  law: { statement: 'For every such list, an attempt whose course\'s counting attempt comes later is marked "diulang".', authority: AUTHORITY, limits: 'As every mark.' },
  check: (card, trace, expected): Verdict => {
    const pick = (m: Marks) => Object.fromEntries(card.rows.filter((r) => expected[r.enrollmentId] === 'diulang').map((r) => [r.enrollmentId, m[r.enrollmentId] ?? null]))
    return differs('marks', DIULANG, pick(marksOf(trace)), pick(expected), 'a replaced attempt is not marked diulang') ?? pass
  },
  calibrations: [{ name: 'a replaced attempt marked passed', law: DIULANG, history: { constructed: 'retaken' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'marks' ? { ...o, value: { r0: 'sudah lulus sebelumnya', r1: null } } : o)) }],
})

const EARLIER = 'earlier attempt'
oracleProperty<History, Marks, Card>({
  ...shared,
  id: 'repeated.earlier',
  owns: ['src/lib/nilai.ts#repeatedIds'],
  law: {
    statement: 'For every such list, an attempt whose course\'s counting attempt comes earlier is marked "sudah lulus sebelumnya" when that attempt passed (final above 0), and "nilai sebelumnya dihitung" when it didn\'t.',
    authority: AUTHORITY,
    limits: 'As every mark.',
  },
  check: (card, trace, expected): Verdict => {
    const earlier = (r: Row) => expected[r.enrollmentId] === 'sudah lulus sebelumnya' || expected[r.enrollmentId] === 'nilai sebelumnya dihitung'
    const pick = (m: Marks) => Object.fromEntries(card.rows.filter(earlier).map((r) => [r.enrollmentId, m[r.enrollmentId] ?? null]))
    return differs('marks', EARLIER, pick(marksOf(trace)), pick(expected), 'the mark says the earlier attempt passed when it did not, or the other way round') ?? pass
  },
  calibrations: [{ name: 'a 0 called passed', law: EARLIER, history: { constructed: 'retake failed then empty' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'marks' ? { ...o, value: { r0: 'diulang', r1: null, r2: 'sudah lulus sebelumnya' } } : o)) }],
})
