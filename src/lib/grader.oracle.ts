/*
This oracle owns what one grader row of the ujian laporan magang or the tugas akhir sends on Simpan, in the staff Nilai
dialog and on the dosen's own Nilai page: a dosen pick, or the role's changed aspects with their `before`, or nothing. It
owns `src/lib/nilai.ts#graderChange`.

```ts
graderChange(penguji1, 'd2', { teori: { text: '85', base: 70 } })       // → { dosenId: 'd2', before: { teori: 70, ... } }: a new dosen, without the boxes
graderChange(penguji1, null, {})                                         // → { dosenId: null }: Kosongkan
graderChange(penguji1, undefined, { teori: { text: 'abc', base: 70 } }) // → 'invalid': nothing is sent
graderChange(penguji1, undefined, { teori: { text: '85', base: 70 } })  // → { scores: { teori: 85 }, before: { teori: 70 } }
graderChange(penguji1, undefined, { format: { text: '85', base: null } }) // → null: a pembimbing aspect is not a penguji's
```

Why are typed boxes dropped when a new dosen is picked? The API clears the last dosen's aspects when the dosen changes and
the new dosen fills their own, so a pick goes without them, even beside a refused box. It carries the role's aspects as the
row shows them as `before`, so a save the last dosen made since is refused (NILAI_BERUBAH) rather than cleared unseen
(SAK-35, 2026-12-12). Without a new pick, one refused box among
the role's aspects holds the whole save back, unlike the nilai sheet, which sends the good rows.

Three parts decide what is sent: the pick, compared with the grader's current dosen; the reading of each box of the
role's own aspects; and for each box its base, the saved value when typing began, beside the value saved now.

The laws. A new dosen goes without the boxes: for every grader row, when the picked dosen differs from the current one,
Simpan sends that pick and, as `before`, each of the role's own aspects as saved on the row (null where empty), whatever was
typed; Kosongkan (null) is sent alone. A refused box stops the save: otherwise, when any box of the
role's own aspects is refused, nothing is sent ('invalid'). Only the changed aspects: otherwise, Simpan sends the role's own
aspects whose reading differs both from the base and from the value saved now, each with the base as `before` (null where
the box began empty), and nothing (null) when no aspect changed; another role's aspects are never sent. No throw: it returns for every grader row and every set of
typed boxes. Authority: `graderChange` ("a new dosen alone (the API clears the last dosen's parts, the new one fills them),
or null alone to remove the dosen (Kosongkan), else only the role's aspects that changed; null when nothing changed,
'invalid' for a bad box"); ARCHITECTURE.md (`before` and NILAI_BERUBAH; ASPEK_SALAH for another role's aspect).
Decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11: these four; the first one's `before` added 2026-12-12 (SAK-35).

When a law breaks, a new dosen's save carries the old dosen's typed aspects, a bad box saves half a form, or an untouched
aspect overwrites a colleague's save.

How the oracle knows. The model compares the pick with the current dosen, reads each box with the reading model the nilai
sheet's oracle uses (`score-box.model.ts`), and lists each role's aspects as SPI's form does. Histories: the three roles,
with no current dosen, d1 or d2, a pick of nothing, Kosongkan, d1 or d2, saved aspects of both roles from a small pool (or
missing), and up to six typed boxes over all eight aspects (an aspect typed twice keeps the last). An aspect key can be present
with no value in either map, which the types allow.

Limits. A grader row with no dosen sends its typed aspects: the dosen's own Nilai page always passes no dosen, and the
API keeps the row's dosen (PATCH /api/me/nilai); the staff dialog turns those boxes off until a dosen is picked. Kosongkan
of a dosen with aspects is sent; the dialog hides it then, and the API refuses it (NILAI_ADA).
*/
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import type { Observation, Verdict } from '@tanstack/oracles'
import { graderChange } from './nilai'
import type { Aspect, TypedCell } from './nilai'
import type { GraderRole } from './labels'
import { readBox } from './score-box.model'
import { defined } from './test-support'

const DECISION = 'Decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11.'
const AUTHORITY = `graderChange: "a new dosen without the typed boxes, with the role's aspects as shown as before (SAK-35), or null alone to remove the dosen (Kosongkan), else only the role's aspects that changed; null when nothing changed, 'invalid' for a bad box"; ARCHITECTURE.md: before and NILAI_BERUBAH, ASPEK_SALAH for another role's aspect. ${DECISION}`
const LIMITS = 'Dosen d1 or d2; saved and typed values from a pool of four (0, 0.01, 50, 80.5); up to six typed boxes. A row with no dosen sends its aspects (the dosen page passes none); Kosongkan of a dosen with aspects is sent, and the API refuses it (NILAI_ADA).'

// SPI's form (ARCHITECTURE.md): the Pembimbing grades three aspects, each penguji five
const PEMBIMBING: Aspect[] = ['format', 'bimbingan', 'ketepatan']
const PENGUJI: Aspect[] = ['pendahuluan', 'teori', 'pembahasan', 'presentasi', 'materi']
const ALL: Aspect[] = [...PEMBIMBING, ...PENGUJI]
const ROLES: GraderRole[] = ['pembimbing', 'penguji_1', 'penguji_2']
const POOL = [0, 1, 5000, 8050] as const // hundredths
const DOSEN = ['d1', 'd2'] as const

const slot = fc.integer({ min: -3, max: POOL.length - 1 }) // -3: key present, undefined, -2: missing, -1: empty
const history = fc.record({
  role: fc.integer({ min: 0, max: 2 }),
  current: fc.integer({ min: -1, max: 1 }), // -1: no dosen
  pick: fc.integer({ min: 0, max: 4 }), // 0, 1: nothing picked, 2: Kosongkan, 3: d1, 4: d2
  saved: fc.tuple(slot, slot, slot, slot, slot, slot, slot, slot),
  // v: -3 key present with no box, -2 refused, -1 empty, else a pool score in style 0-2; base: -2 the value saved now, -1 empty, else a pool score
  typed: fc.array(fc.record({ aspect: fc.integer({ min: 0, max: 7 }), v: fc.integer({ min: -3, max: POOL.length - 1 }), style: fc.integer({ min: 0, max: 2 }), base: fc.integer({ min: -2, max: POOL.length - 1 }) }), { maxLength: 6 }),
})
type History = { role: number; current: number; pick: number; saved: number[]; typed: { aspect: number; v: number; style: number; base: number }[] }
type Row = { role: GraderRole; dosen: { id: string } | null; scores: Partial<Record<Aspect, number | null>> }
type Plan = { g: Row; picked: string | null | undefined; typed: Partial<Record<Aspect, TypedCell>> }
type Sent = { dosenId: string | null; before?: Partial<Record<Aspect, number | null>> } | { scores: Partial<Record<Aspect, number | null>>; before: Partial<Record<Aspect, number | null>> } | 'invalid' | null

const score = (i: number) => (i < 0 ? null : defined(POOL[i]) / 100)
const REFUSED = ['5,555', 'abc', '101'] as const
function typedText(v: number, style: number): string {
  if (v === -2) return defined(REFUSED[style])
  if (v === -1) return defined(['', ' ', '\t'][style])
  const h = defined(POOL[v])
  const text = String(h / 100)
  return style === 0 ? text : style === 1 ? text.replace('.', ',') : ` 0${text.replace('.', ',')} `
}

function resolve(h: History): Plan {
  const scores: Row['scores'] = {}
  h.saved.forEach((s, i) => {
    const a = defined(ALL[i])
    if (s === -3) scores[a] = undefined
    else if (s !== -2) scores[a] = score(s)
  })
  const typed: Plan['typed'] = {}
  for (const t of h.typed) {
    const a = defined(ALL[t.aspect])
    if (t.v === -3) {
      typed[a] = undefined
      continue
    }
    typed[a] = { text: typedText(t.v, t.style), base: t.base === -2 ? (scores[a] ?? null) : score(t.base) }
  }
  const picked = h.pick < 2 ? undefined : h.pick === 2 ? null : defined(DOSEN[h.pick - 3])
  return { g: { role: defined(ROLES[h.role]), dosen: h.current < 0 ? null : { id: defined(DOSEN[h.current]) }, scores }, picked, typed }
}

/** The pick first; then the role's own boxes: any refused stops the save, else the ones changed from base and saved now */
function expectedSent(plan: Plan): Sent {
  const own = plan.g.role === 'pembimbing' ? PEMBIMBING : PENGUJI
  if (plan.picked !== undefined && plan.picked !== (plan.g.dosen?.id ?? null))
    return plan.picked === null ? { dosenId: null } : { dosenId: plan.picked, before: Object.fromEntries(own.map((a) => [a, plan.g.scores[a] ?? null])) }
  if (own.some((a) => plan.typed[a] && readBox(plan.typed[a].text) === 'invalid')) return 'invalid'
  const scores: Partial<Record<Aspect, number | null>> = {}
  const before: Partial<Record<Aspect, number | null>> = {}
  for (const a of own) {
    const cell = plan.typed[a]
    if (!cell) continue
    const read = readBox(cell.text)
    if (read !== cell.base && read !== (plan.g.scores[a] ?? null)) {
      scores[a] = read as number | null
      before[a] = cell.base
    }
  }
  return Object.keys(scores).length > 0 ? { scores, before } : null
}

function states(plan: Plan): string[] {
  const out = new Set<string>()
  const sent = expectedSent(plan)
  const own = plan.g.role === 'pembimbing' ? PEMBIMBING : PENGUJI
  if (sent !== null && sent !== 'invalid' && 'dosenId' in sent) {
    out.add(sent.dosenId === null ? 'kosongkan' : 'new dosen')
    if (Object.keys(plan.typed).length > 0) out.add('new dosen beside typed boxes')
    if (own.some((a) => plan.typed[a] && readBox(plan.typed[a].text) === 'invalid')) out.add('new dosen beside a refused box')
  } else {
    if (plan.picked !== undefined) out.add('current dosen picked again')
    if (sent === 'invalid') out.add('refused box')
    else if (sent === null) out.add('nothing to save')
    else {
      out.add('aspects sent')
      if (own.some((a) => a in sent.scores && sent.before[a] !== (plan.g.scores[a] ?? null))) out.add('before is not the value saved now')
    }
    for (const a of own) {
      const cell = plan.typed[a]
      if (cell && !(a in plan.g.scores) && readBox(cell.text) === null && cell.base !== null) out.add('saved aspect missing, box emptied')
    }
    if (own.some((a) => (a in plan.g.scores && plan.g.scores[a] === undefined) || (a in plan.typed && plan.typed[a] === undefined))) out.add('key with no value')
    if (Object.keys(plan.typed).some((a) => !own.includes(a as Aspect))) out.add('other role typed')
  }
  return [...out]
}
const STATES = ['new dosen', 'kosongkan', 'new dosen beside typed boxes', 'new dosen beside a refused box', 'current dosen picked again', 'refused box', 'nothing to save', 'aspects sent', 'before is not the value saved now', 'saved aspect missing, box emptied', 'key with no value', 'other role typed'] as const

const EMPTY: number[] = [-2, -2, -2, -2, -2, -2, -2, -2]
const at = (aspect: number, v: number, style: number, base: number) => ({ aspect, v, style, base })
const constructed = [
  // A penguji with d1 and a saved 80,5 teori, abc typed over it, then d2 picked: d2 alone
  { name: 'new dosen', enters: ['new dosen', 'new dosen beside typed boxes', 'new dosen beside a refused box'], build: (): History => ({ role: 1, current: 0, pick: 4, saved: [-2, -2, -2, -2, 3, -2, -2, -2], typed: [at(4, -2, 1, -2)] }) },
  { name: 'kosongkan', enters: ['kosongkan'], build: (): History => ({ role: 2, current: 1, pick: 2, saved: EMPTY, typed: [] }) },
  { name: 'same dosen', enters: ['current dosen picked again', 'aspects sent'], build: (): History => ({ role: 0, current: 0, pick: 3, saved: [2, -1, -2, -2, -2, -2, -2, -2], typed: [at(1, 3, 1, -2)] }) },
  // A changed box beside a refused one: nothing is sent
  { name: 'refused', enters: ['refused box'], build: (): History => ({ role: 1, current: 0, pick: 0, saved: EMPTY, typed: [at(3, 2, 0, -1), at(7, -2, 2, -1)] }) },
  // 50 typed back over a saved 50; a pembimbing box typed on a penguji row: nothing to save
  { name: 'typed back', enters: ['nothing to save', 'other role typed'], build: (): History => ({ role: 2, current: 1, pick: 1, saved: [-2, -2, -2, 2, -2, -2, -2, -2], typed: [at(3, 3, 1, -2), at(3, 2, 2, -2), at(0, 3, 0, -1)] }) },
  // Began empty; a colleague saved 80,5 since and 0,01 was typed: sent with before null, which the API refuses
  { name: 'stale base', enters: ['aspects sent', 'before is not the value saved now'], build: (): History => ({ role: 0, current: 1, pick: 0, saved: [3, -2, -2, -2, -2, -2, -2, -2], typed: [at(0, 1, 1, -1), at(2, -1, 0, -2)] }) },
  // Teori missing from the saved row, its box emptied over a base of 50: missing is empty, so nothing to save
  { name: 'missing emptied', enters: ['saved aspect missing, box emptied', 'nothing to save'], build: (): History => ({ role: 1, current: 0, pick: 0, saved: EMPTY, typed: [at(4, -1, 0, 2)] }) },
  // Keys with no value read as no key: bimbingan has no box, ketepatan emptied over 50 is unchanged, format 80,5 is sent
  { name: 'no value', enters: ['key with no value', 'aspects sent'], build: (): History => ({ role: 0, current: 0, pick: 0, saved: [-3, -3, -3, -2, -2, -2, -2, -2], typed: [at(1, -3, 0, -1), at(0, 3, 1, -1), at(2, -1, 0, 2)] }) },
]

const seen = (trace: ReadonlyArray<Observation>) => trace.find((o) => o.checkpoint === 'sent')?.value
function drive(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  try {
    observe('sent', graderChange(plan.g, plan.picked, plan.typed))
  } catch (error) {
    observe('sent', { error: String(error) })
  }
}
const shared = { histories: { arbitrary: history, states: [...STATES], runs: 200, fixedSeeds: [1], constructed }, resolve, model: expectedSent, reached: states, driver: drive }
const isPick = (s: Sent) => s !== null && s !== 'invalid' && 'dosenId' in s

const NEW_DOSEN = 'a new dosen goes alone'
oracleProperty<History, Sent, Plan>({
  ...shared,
  id: 'grader.newDosen',
  owns: ['src/lib/nilai.ts#graderChange'],
  law: { statement: 'For every grader row, when the picked dosen differs from the current one (null is Kosongkan), Simpan sends only that pick, whatever was typed.', authority: AUTHORITY, limits: LIMITS },
  check: (_plan, trace, expected): Verdict => (isPick(expected) ? differs('sent', NEW_DOSEN, seen(trace), expected, 'a new dosen is not sent alone') ?? pass : pass),
  calibrations: [{ name: 'typed aspects sent with the new dosen', law: NEW_DOSEN, history: { constructed: 'new dosen' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'sent' ? { ...o, value: { dosenId: 'd2', scores: { teori: null } } } : o)) }],
})

const REFUSED_BOX = 'a refused box stops the save'
oracleProperty<History, Sent, Plan>({
  ...shared,
  id: 'grader.refused',
  owns: ['src/lib/nilai.ts#graderChange'],
  law: { statement: 'For every grader row without a new pick, when any box of the role\'s own aspects is refused, nothing is sent (\'invalid\').', authority: AUTHORITY, limits: LIMITS },
  check: (_plan, trace, expected): Verdict => (expected === 'invalid' ? differs('sent', REFUSED_BOX, seen(trace), expected, 'a form with a refused box is sent') ?? pass : pass),
  calibrations: [{ name: 'the good box sent', law: REFUSED_BOX, history: { constructed: 'refused' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'sent' ? { ...o, value: { scores: { pendahuluan: 50 }, before: { pendahuluan: null } } } : o)) }],
})

const CHANGED = 'only the changed aspects'
oracleProperty<History, Sent, Plan>({
  ...shared,
  id: 'grader.changed',
  owns: ['src/lib/nilai.ts#graderChange'],
  law: {
    statement: 'For every grader row without a new pick or a refused box, Simpan sends the role\'s own aspects whose reading differs both from the base and from the value saved now, each with the base as before (null where the box began empty), and nothing (null) when no aspect changed; another role\'s aspects are never sent.',
    authority: AUTHORITY,
    limits: LIMITS,
  },
  check: (_plan, trace, expected): Verdict => (!isPick(expected) && expected !== 'invalid' ? differs('sent', CHANGED, seen(trace), expected, 'other aspects, values or befores are sent') ?? pass : pass),
  calibrations: [{ name: 'before is the value saved now', law: CHANGED, history: { constructed: 'stale base' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'sent' ? { ...o, value: { scores: { format: 0.01 }, before: { format: 80.5 } } } : o)) }],
})

const NO_THROW = 'no throw'
oracleProperty<History, Sent, Plan>({
  ...shared,
  id: 'grader.noThrow',
  owns: ['src/lib/nilai.ts#graderChange'],
  law: { statement: 'graderChange returns for every grader row and every set of typed boxes.', authority: `It returns a value by its type; the dialog calls it on every render. ${DECISION}`, limits: LIMITS },
  check: (_plan, trace): Verdict => {
    const got = seen(trace)
    return typeof got === 'object' && got !== null && 'error' in got ? differs('sent', NO_THROW, got, 'a returned value', 'graderChange threw') ?? pass : pass
  },
  calibrations: [{ name: 'a throw', law: NO_THROW, history: { constructed: 'kosongkan' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'sent' ? { ...o, value: { error: 'TypeError' } } : o)) }],
})
