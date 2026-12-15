/*
This oracle owns what a keystroke in a score box keeps: the text, and the base sent as `before` on Simpan, in the nilai
sheet, the staff Nilai dialog of the magang and tugas akhir grades, and the dosen's own Nilai page. It owns
`src/lib/nilai.ts#typeInto`.

```ts
typeInto({}, 'tugas', '8', 50)                                  // → { tugas: { text: '8', base: 50 } }
typeInto({ tugas: { text: '8', base: 50 } }, 'tugas', '85', 70) // → { tugas: { text: '85', base: 50 } }: a refetch brought 70
typeInto({ tugas: { text: '8', base: null } }, 'tugas', '85', 70) // → base null stays: the box began empty
```

Why does the base outlive a refetch? It is what the save tells the API the dosen saw. If a colleague saved 70 while the
dosen was typing over a 50, the save must carry 50 so the API refuses it (NILAI_BERUBAH) instead of overwriting the 70.
A base taken again at a later keystroke would carry 70, and the colleague's save would be lost without a word.

Three parts decide the boxes after a keystroke: which boxes were typed into before, the value saved when each was first
typed into, and the text typed last.

The law. The base: for every sequence of keystrokes into score boxes, with the saved values changing in between (a
refetch), each typed box keeps the text typed into it last and, as its base, the value saved when it was first typed
into, empty included; a box not typed into stays out. Authority: decision by dharmawipraja (GitHub dharmawipraja),
2026-12-11 ("before is the saved value when the box was first typed into"); ARCHITECTURE.md (`before` and NILAI_BERUBAH).

When the law breaks, a save made over a colleague's goes through and overwrites it, or a box that began empty is sent with
a `before` it never showed.

How the oracle knows. The model keeps, per box, the saved value at its first keystroke and the last text. Histories: three
boxes with saved values from a small pool (or empty), then up to twelve steps, each a keystroke into a box or a refetch
that changes a box's saved value; the driver records the boxes after every keystroke.

Limits. The forms clear the typed boxes after a save or a refused one (NILAI_BERUBAH); `typeInto` doesn't see that, and
the law speaks of the keystrokes since. That a form calls `typeInto` on every keystroke is read from its code, not driven.
*/
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import type { Observation, Verdict } from '@tanstack/oracles'
import { typeInto } from './nilai'
import type { TypedCell } from './nilai'
import { defined } from './test-support'

const BOXES = ['kehadiran', 'tugas', 'ujian'] as const
type Box = (typeof BOXES)[number]
const POOL = [null, 0, 50, 70] as const
const TEXTS = ['', '8', '85', '85,5', 'abc'] as const

const slot = fc.integer({ min: 0, max: POOL.length - 1 })
// kind 0: a keystroke of text into box, 1: a refetch bringing value for box
const step = fc.record({ kind: fc.integer({ min: 0, max: 1 }), box: fc.integer({ min: 0, max: 2 }), text: fc.integer({ min: 0, max: TEXTS.length - 1 }), value: slot })
const history = fc.record({ saved: fc.tuple(slot, slot, slot), steps: fc.array(step, { maxLength: 12 }) })
type Step = { kind: number; box: number; text: number; value: number }
type History = { saved: [number, number, number]; steps: Step[] }
type Typed = Partial<Record<Box, TypedCell>>
type Plan = { saved: Record<Box, number | null>; steps: ({ type: Box; text: string } | { refetch: Box; value: number | null })[] }

function resolve(h: History): Plan {
  return {
    saved: { kehadiran: defined(POOL[h.saved[0]]), tugas: defined(POOL[h.saved[1]]), ujian: defined(POOL[h.saved[2]]) },
    steps: h.steps.map((s) => (s.kind === 0 ? { type: defined(BOXES[s.box]), text: defined(TEXTS[s.text]) } : { refetch: defined(BOXES[s.box]), value: defined(POOL[s.value]) })),
  }
}

/** After each keystroke: every box typed into so far, its last text, and the value saved at its first keystroke */
function expectedBoxes(plan: Plan): Typed[] {
  const saved = { ...plan.saved }
  const first = new Map<Box, number | null>()
  const last = new Map<Box, string>()
  const out: Typed[] = []
  for (const s of plan.steps) {
    if ('refetch' in s) {
      saved[s.refetch] = s.value
      continue
    }
    if (!first.has(s.type)) first.set(s.type, saved[s.type])
    last.set(s.type, s.text)
    out.push(Object.fromEntries([...last].map(([b, text]) => [b, { text, base: first.get(b) ?? null }])))
  }
  return out
}

function states(plan: Plan): string[] {
  const out = new Set<string>()
  const saved = { ...plan.saved }
  const first = new Map<Box, number | null>()
  for (const s of plan.steps) {
    if ('refetch' in s) {
      saved[s.refetch] = s.value
      continue
    }
    if (!first.has(s.type)) first.set(s.type, saved[s.type])
    else if (first.get(s.type) !== saved[s.type]) out.add(first.get(s.type) === null ? 'began empty, saved since' : 'typed again after a refetch')
    else out.add('typed again')
  }
  if (first.size > 1) out.add('two boxes')
  if (first.size === 0) out.add('nothing typed')
  return [...out]
}
const STATES = ['typed again', 'typed again after a refetch', 'began empty, saved since', 'two boxes', 'nothing typed'] as const

const at = (kind: number, box: number, text: number, value: number): Step => ({ kind, box, text, value })
const constructed = [
  // Tugas 50: 8 typed, a colleague's 70 refetched, 85 typed: the base stays 50
  { name: 'refetch between keystrokes', enters: ['typed again after a refetch'], build: (): History => ({ saved: [0, 2, 0], steps: [at(0, 1, 1, 0), at(1, 1, 0, 3), at(0, 1, 2, 0)] }) },
  // Ujian empty: 8 typed, a 0 refetched, 85,5 typed: the base stays empty
  { name: 'began empty', enters: ['began empty, saved since'], build: (): History => ({ saved: [2, 2, 0], steps: [at(0, 2, 1, 2), at(1, 2, 0, 1), at(0, 2, 3, 3)] }) },
  // Kehadiran then tugas, each typed twice, with no refetch
  { name: 'two boxes', enters: ['two boxes', 'typed again'], build: (): History => ({ saved: [3, 1, 2], steps: [at(0, 0, 1, 0), at(0, 1, 4, 0), at(0, 0, 0, 0), at(0, 1, 2, 0)] }) },
  { name: 'refetch only', enters: ['nothing typed'], build: (): History => ({ saved: [0, 0, 0], steps: [at(1, 0, 0, 2)] }) },
]

const BASE = 'the base'
oracleProperty<History, Typed[], Plan>({
  id: 'typing.base',
  owns: ['src/lib/nilai.ts#typeInto'],
  law: {
    statement: 'For every sequence of keystrokes into score boxes, with the saved values changing in between, each typed box keeps the text typed into it last and, as its base, the value saved when it was first typed into, empty included; a box not typed into stays out.',
    authority: 'Decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11: "before is the saved value when the box was first typed into"; ARCHITECTURE.md: before and NILAI_BERUBAH.',
    limits: 'Three boxes; saved values empty, 0, 50 or 70; up to twelve keystrokes and refetches; the keystrokes since the last save or refusal.',
  },
  histories: { arbitrary: history, states: [...STATES], runs: 200, fixedSeeds: [1], constructed },
  resolve,
  model: expectedBoxes,
  reached: states,
  driver: (plan, observe) => {
    const saved = { ...plan.saved }
    let typed: Typed = {}
    const after: unknown[] = []
    try {
      for (const s of plan.steps) {
        if ('refetch' in s) saved[s.refetch] = s.value
        else {
          typed = typeInto(typed, s.type, s.text, saved[s.type])
          after.push(typed)
        }
      }
      observe('boxes', after)
    } catch (error) {
      observe('boxes', { error: String(error) })
    }
  },
  check: (_plan, trace: ReadonlyArray<Observation>, expected): Verdict =>
    differs('boxes', BASE, trace.find((o) => o.checkpoint === 'boxes')?.value, expected, 'a box keeps another text or another base') ?? pass,
  calibrations: [{
    name: 'the base taken again after a refetch',
    law: BASE,
    history: { constructed: 'refetch between keystrokes' },
    corrupt: (trace) => trace.map((o) => (o.checkpoint === 'boxes' ? { ...o, value: [{ tugas: { text: '8', base: 50 } }, { tugas: { text: '85', base: 70 } }] } : o)),
  }],
})
