/*
This oracle owns what the nilai sheet's Simpan sends: how a score box reads what was typed (`parseScoreInput`), how a
saved score shows in its box (`scoreText`), and which cells go in the PUT (`changedRows`). It owns those three functions
in `src/lib/nilai.ts`.

```ts
parseScoreInput('54,5') // → 54.5: a comma or a point, at most 2 decimals, 0 to 100
parseScoreInput('  ')   // → null: not entered
parseScoreInput('5,')   // → 'invalid': the box turns red and Simpan waits
parseScoreInput(scoreText(87.5)) // → 87.5, shown as '87,5'
changedRows(sheet, { a: { ujian: { text: '85', base: null } } }, weights)
                        // → ujian 85 sent for a, with before null, when 85 isn't saved now
```

A box that was typed into and typed back is the case to get right. A dosen types 70 over a saved 60, then 60 again: the
box reads 60, which is the value it began from, so nothing is sent. Meanwhile a colleague saved 65 and a refetch brought
it in: the box still reads 60, still nothing is sent, and the colleague's 65 stays. Had the dosen kept 70, Simpan sends
70 with `before` 60, and the API refuses it (NILAI_BERUBAH) instead of overwriting 65.

Three parts make this work: the reading of a box, which turns text into a score, nothing, or a refusal; the base, the
saved value a box had when typing began; and the saved value now, which a refetch may have changed since.

The laws. Reading a box: for every text typed in a score box, an empty or blank box is not entered (null), ASCII digits
with at most one comma or point followed by one or two digits, from 0 to 100, are that number, and anything else is
refused. Authority: `parseScoreInput` "empty is null (not entered), 0 to 100 with at most 2 decimals, comma or point";
the API stores a score as numeric(5,2), "0 to 100, at most two decimals" (academic-api `magang/nilai.ts`). Round trip:
for every saved score, its box shows it with a comma and no trailing zeros, and reading the box back gives the same
score, so a box nobody touched is never a change. Simpan sends exactly the edits: for every sheet and every set of typed
boxes, Simpan sends, row by row, only the boxes of components weighted above 0 whose reading differs both from the base
and from the value saved now, each with the base as `before`, and counts every refused box of those components on rows
on the sheet; a weight 0 component, a row not on the sheet (its boxes, refused or not, are out of sight and can't be fixed),
and a row with nothing changed send nothing. Authority: `changedRows`, and the API's
NilaiSheetInput ("only the components sent change; null empties one", NILAI_BERUBAH on a stale `before`). No throw: none
of the three throws for any text or any sheet. Decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11: these four, and a refused box on a row not on the sheet
doesn't count.

When reading breaks, a dosen's 54,5 is saved as 545 or refused; when the round trip breaks, an untouched box shows a
dot and Simpan sends it; when Simpan sends too much, a colleague's save is overwritten or refused for a box nobody
changed.

How the oracle knows. The reading model works in whole hundredths from the digits, never through `Number` of the text.
The display model writes the hundredths with a comma. The Simpan model walks the rows and the weighted components in
the sheet's fixed order and reads each box with the reading model. Histories: box texts built from a sign, digits,
separators, decimals and spaces, plus forms people mistype (0x10, 1e1, full-width digits) and any text; every saved
score from 0 to 100; sheets of up to 4 rows over a small pool of scores, so a typed value often equals the base or the
saved one, with boxes typed in any order, typed twice, on hidden columns and on rows not on the sheet.

Limits. The amber dot beside a box repeats the Simpan rule inside `nilai-sheet.tsx`, which this oracle doesn't call.
Weights are 0, 20 or 50; sheets have at most 4 rows and 8 typed boxes.
*/
import fc from 'fast-check'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import type { Observation, Verdict } from '@tanstack/oracles'
import { changedRows, parseScoreInput, scoreText } from './nilai'
import type { Component, TypedScores, Weights } from './nilai'
import { readBox } from './score-box.model'
import { defined } from './test-support'

const DECISION = 'Decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11.'
// The sheet's fixed column order (visibleComponents: "in the fixed order")
const COMPONENTS: Component[] = ['kehadiran', 'tugas', 'sikap', 'praktik', 'ujian']

const seen = (trace: ReadonlyArray<Observation>, checkpoint: string) => trace.find((o) => o.checkpoint === checkpoint)?.value
function run(observe: (checkpoint: string, value: unknown) => void, checkpoint: string, f: () => unknown) {
  try {
    observe(checkpoint, f())
  } catch (error) {
    observe(checkpoint, { error: String(error) })
  }
}

// ---- The models

/** A saved score in its box: whole hundredths written with a comma, trailing zeros dropped */
function shown(hundredths: number | null): string {
  if (hundredths === null) return ''
  const decimals = String(hundredths % 100).padStart(2, '0').replace(/0+$/, '')
  return decimals ? `${Math.floor(hundredths / 100)},${decimals}` : String(Math.floor(hundredths / 100))
}

// ---- Reading a box

const DIGIT = fc.constantFrom('0', '1', '2', '5', '9')
const digits = (maxLength: number) => fc.string({ unit: DIGIT, maxLength })
// Forms a person types by mistake, or that JavaScript's Number would read
const ODD = ['0x10', '0b11', '0o7', '1e1', '５', '٣', '1 000', 'Infinity', 'NaN', '\ud800', '1_0', '−5'] as const
const boxText = fc.record({
  // 0: built from parts, 1: an odd form, 2: any text
  kind: fc.integer({ min: 0, max: 2 }),
  lead: fc.constantFrom('', ' ', '\t', ' ', '　'),
  sign: fc.constantFrom('', '+', '-'),
  whole: digits(4),
  separator: fc.constantFrom('', ',', '.', ',,', ',.', '.,'),
  frac: digits(3),
  tail: fc.constantFrom('', ' ', '\n', '%', 'e1', ',', '.5'),
  odd: fc.constantFrom(...ODD),
  any: fc.string({ unit: 'binary', maxLength: 8 }),
})
type BoxText = { kind: number; lead: string; sign: string; whole: string; separator: string; frac: string; tail: string; odd: string; any: string }
const render = (b: BoxText) => (b.kind === 0 ? b.lead + b.sign + b.whole + b.separator + b.frac + b.tail : b.kind === 1 ? b.odd : b.any)

function readingState(text: string): string {
  const read = readBox(text)
  const t = text.trim()
  if (read === null) return 'blank'
  if (read !== 'invalid') return read === 100 ? 'exactly 100' : t.includes(',') ? 'comma score' : t.includes('.') ? 'point score' : 'whole score'
  if (/^\d+[,.]?\d*$/.test(t) && !/[,.]\d{3}/.test(t) && !/[,.]$/.test(t)) return 'over 100'
  if (/^\d+[,.]\d{3,}$/.test(t)) return 'three decimals'
  if (/^[,.]\d+$/.test(t)) return 'leading separator'
  if (/^\d+[,.]$/.test(t)) return 'trailing separator'
  return 'other text'
}
const READING_STATES = ['blank', 'comma score', 'point score', 'whole score', 'exactly 100', 'over 100', 'three decimals', 'leading separator', 'trailing separator', 'other text'] as const
const parts = (lead: string, whole: string, separator: string, frac: string, tail = ''): BoxText => ({ kind: 0, lead, sign: '', whole, separator, frac, tail, odd: '0x10', any: '' })
const readingConstructed = [
  { name: 'blank', enters: ['blank'], build: (): BoxText => parts(' ', '', '', '', ' ') },
  { name: 'comma', enters: ['comma score'], build: (): BoxText => parts(' ', '52', ',', '5') },
  { name: 'point', enters: ['point score'], build: (): BoxText => parts('', '0', '.', '05') },
  { name: 'whole', enters: ['whole score'], build: (): BoxText => parts('', '0090', '', '') },
  { name: 'hundred', enters: ['exactly 100'], build: (): BoxText => parts('', '100', ',', '00') },
  { name: 'over', enters: ['over 100'], build: (): BoxText => parts('', '100', '.', '01') },
  { name: 'three decimals', enters: ['three decimals'], build: (): BoxText => parts('', '52', ',', '555') },
  { name: 'trailing separator', enters: ['trailing separator'], build: (): BoxText => parts('', '5', ',', '') },
  { name: 'leading comma', enters: ['leading separator'], build: (): BoxText => parts('', '', ',', '5') },
  { name: 'leading point', enters: ['leading separator'], build: (): BoxText => parts(' ', '', '.', '50') },
  { name: 'hex', enters: ['other text'], build: (): BoxText => ({ ...parts('', '', '', ''), kind: 1, odd: '0x10' }) },
]

const READING = 'reading a box'
oracleProperty<BoxText, number | null | 'invalid', string>({
  id: 'nilai.read',
  law: {
    statement: 'For every text typed in a score box, an empty or blank box is null, ASCII digits with at most one comma or point followed by one or two digits, from 0 to 100, are that number, and anything else is invalid.',
    authority: `parseScoreInput: "empty is null (not entered), 0 to 100 with at most 2 decimals, comma or point"; the API stores numeric(5,2), "0 to 100, at most two decimals". ${DECISION}`,
    limits: 'Texts up to 8 characters, or built from up to 4 whole digits and 3 decimals.',
  },
  owns: ['src/lib/nilai.ts#parseScoreInput'],
  histories: { arbitrary: boxText, states: [...READING_STATES], runs: 200, fixedSeeds: [1], constructed: readingConstructed },
  resolve: render,
  model: readBox,
  reached: (text) => [readingState(text)],
  driver: (text, observe) => run(observe, 'read', () => parseScoreInput(text)),
  check: (_text, trace, expected): Verdict => differs('read', READING, seen(trace, 'read'), expected, 'the box reads the text as something else') ?? pass,
  calibrations: [{ name: 'a comma read as a thousands separator', law: READING, history: { constructed: 'comma' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'read' ? { ...o, value: 525 } : o)) }],
})

// ---- Round trip

const savedScore = fc.record({ empty: fc.boolean(), hundredths: fc.integer({ min: 0, max: 10_000 }) })
type SavedScore = { empty: boolean; hundredths: number }
const ROUND_TRIP = 'round trip'
oracleProperty<SavedScore, { shows: string; readsBack: number | null }, number | null>({
  id: 'nilai.roundTrip',
  law: {
    statement: 'For every saved score, its box shows it with a comma and no trailing zeros, and reading the box back gives the same score.',
    authority: `scoreText: "a saved score as it is shown in a box"; changedRows: "a cell left at the value it started from drops out". ${DECISION}`,
    limits: 'Saved scores are the API\'s: 0 to 100 in hundredths, or empty.',
  },
  owns: ['src/lib/nilai.ts#scoreText', 'src/lib/nilai.ts#parseScoreInput'],
  histories: {
    arbitrary: savedScore,
    states: ['empty', 'zero', 'whole', 'one decimal', 'two decimals'],
    runs: 200,
    fixedSeeds: [1],
    constructed: [
      { name: 'empty', enters: ['empty'], build: (): SavedScore => ({ empty: true, hundredths: 0 }) },
      // A 0 is a nilai (not passed), so its box shows 0, not blank
      { name: 'zero', enters: ['zero'], build: (): SavedScore => ({ empty: false, hundredths: 0 }) },
      { name: 'hundred', enters: ['whole'], build: (): SavedScore => ({ empty: false, hundredths: 10_000 }) },
      { name: 'half', enters: ['one decimal'], build: (): SavedScore => ({ empty: false, hundredths: 8750 }) },
      { name: 'small', enters: ['two decimals'], build: (): SavedScore => ({ empty: false, hundredths: 7 }) },
    ],
  },
  resolve: (s) => (s.empty ? null : s.hundredths),
  model: (h) => ({ shows: shown(h), readsBack: h === null ? null : h / 100 }),
  reached: (h) => [h === null ? 'empty' : h === 0 ? 'zero' : h % 100 === 0 ? 'whole' : h % 10 === 0 ? 'one decimal' : 'two decimals'],
  driver: (h, observe) =>
    run(observe, 'box', () => {
      const shows = scoreText(h === null ? null : h / 100)
      return { shows, readsBack: parseScoreInput(shows) }
    }),
  check: (_h, trace, expected): Verdict => differs('box', ROUND_TRIP, seen(trace, 'box'), expected, 'the box shows the score otherwise, or reads it back as another') ?? pass,
  calibrations: [{ name: 'a point instead of a comma', law: ROUND_TRIP, history: { constructed: 'half' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'box' ? { ...o, value: { shows: '87.5', readsBack: 87.5 } } : o)) }],
})

// ---- Simpan

// Scores in hundredths; a small pool, so a typed value often equals the base or the saved one
const POOL = [0, 1, 5000, 5050, 8750, 10_000] as const
const slot = fc.integer({ min: -1, max: POOL.length - 1 }) // -1: empty
const weight = fc.constantFrom(0, 20, 50)
const sheetHistory = fc.record({
  weights: fc.tuple(weight, weight, weight, weight, weight),
  rows: fc.array(fc.tuple(slot, slot, slot, slot, slot), { maxLength: 4 }),
  // row 0-4 (a row past the sheet's end is not on it), comp 0-4; text v: -2 refused, -1 empty, else a pool score in style 0-2;
  // base: -2 the value saved now, -1 empty, else a pool score
  typed: fc.array(
    fc.record({ row: fc.integer({ min: 0, max: 4 }), comp: fc.integer({ min: 0, max: 4 }), v: fc.integer({ min: -2, max: POOL.length - 1 }), style: fc.integer({ min: 0, max: 2 }), base: fc.integer({ min: -2, max: POOL.length - 1 }) }),
    { maxLength: 8 },
  ),
})
type SheetHistory = { weights: number[]; rows: number[][]; typed: { row: number; comp: number; v: number; style: number; base: number }[] }
type SheetRow = { enrollmentId: string; scores: Record<Component, number | null> }
type Sheet = { rows: SheetRow[]; typed: TypedScores; weights: Weights }
type Cells = Partial<Record<Component, number | null>>
type Sent = { rows: { enrollmentId: string; scores: Cells; before: Cells }[]; invalid: number }

const score = (i: number) => (i < 0 ? null : defined(POOL[i]) / 100)
const REFUSED = ['5,555', 'abc', '101'] as const
function typedText(v: number, style: number): string {
  if (v === -2) return defined(REFUSED[style])
  if (v === -1) return defined(['', ' ', '\t'][style])
  const text = shown(defined(POOL[v]))
  return style === 0 ? text.replace(',', '.') : style === 1 ? (text.includes(',') ? text.padEnd(text.indexOf(',') + 3, '0') : `${text},00`) : ` 0${text} `
}

function resolveSheet(h: SheetHistory): Sheet {
  const weights = Object.fromEntries(COMPONENTS.map((c, i) => [c, h.weights[i]])) as Weights
  const rows = h.rows.map((slots, r) => ({ enrollmentId: `e${r}`, scores: Object.fromEntries(COMPONENTS.map((c, i) => [c, score(defined(slots[i]))])) as Record<Component, number | null> }))
  const typed: TypedScores = {}
  for (const t of h.typed) {
    const c = defined(COMPONENTS[t.comp])
    const savedNow = t.row < rows.length ? defined(rows[t.row]).scores[c] : null
    // A box typed twice keeps its last text, as the sheet's state does
    typed[`e${t.row}`] = { ...typed[`e${t.row}`], [c]: { text: typedText(t.v, t.style), base: t.base === -2 ? savedNow : score(t.base) } }
  }
  return { rows, typed, weights }
}

/** Simpan: row by row in the sheet's order, each component weighted above 0 in the fixed order, read by the reading model */
function expectedSent(sheet: Sheet): Sent {
  const out: Sent['rows'] = []
  let invalid = 0
  for (const row of sheet.rows) {
    const scores: Cells = {}
    const before: Cells = {}
    for (const c of COMPONENTS) {
      const cell = sheet.typed[row.enrollmentId]?.[c]
      if (sheet.weights[c] <= 0 || cell === undefined) continue
      const read = readBox(cell.text)
      if (read === 'invalid') invalid++
      else if (read !== cell.base && read !== row.scores[c]) {
        scores[c] = read
        before[c] = cell.base
      }
    }
    if (Object.keys(scores).length > 0) out.push({ enrollmentId: row.enrollmentId, scores, before })
  }
  return { rows: out, invalid }
}

function simpanStates(sheet: Sheet): string[] {
  const states = new Set<string>()
  for (const [id, cells] of Object.entries(sheet.typed)) {
    const row = sheet.rows.find((r) => r.enrollmentId === id)
    if (!row) states.add('not on sheet')
    if (!row && Object.values(cells).some((cell) => cell && readBox(cell.text) === 'invalid')) states.add('refused box off the sheet')
    for (const [c, cell] of Object.entries(cells) as [Component, { text: string; base: number | null }][]) {
      if (!row) continue
      const read = readBox(cell.text)
      if (sheet.weights[c] <= 0) states.add('hidden column')
      else if (read === 'invalid') states.add('refused box')
      else if (read === cell.base) states.add(cell.base === row.scores[c] ? 'back to base' : 'back to base, saved since')
      else if (read === row.scores[c]) states.add('colleague value')
      else states.add(read === null ? 'cleared' : 'sent')
    }
  }
  return [...states]
}
const SIMPAN_STATES = ['sent', 'cleared', 'back to base', 'back to base, saved since', 'colleague value', 'hidden column', 'refused box', 'not on sheet', 'refused box off the sheet'] as const
const at = (row: number, comp: number, v: number, style: number, base: number) => ({ row, comp, v, style, base })
const ALL_WEIGHTED = [20, 20, 20, 20, 20]
const simpanConstructed = [
  // 52,5 typed over a saved 50: sent with before 50
  { name: 'edit', enters: ['sent'], build: (): SheetHistory => ({ weights: ALL_WEIGHTED, rows: [[2, 2, 2, 2, 2]], typed: [at(0, 4, 3, 1, -2)] }) },
  { name: 'clear', enters: ['cleared'], build: (): SheetHistory => ({ weights: ALL_WEIGHTED, rows: [[2, 2, 2, 2, 2]], typed: [at(0, 1, -1, 1, -2)] }) },
  // 87,5 typed over 50, then 50 typed again: nothing to send
  { name: 'typed back', enters: ['back to base'], build: (): SheetHistory => ({ weights: ALL_WEIGHTED, rows: [[2, 2, 2, 2, 2]], typed: [at(0, 0, 4, 0, -2), at(0, 0, 2, 2, -2)] }) },
  // Began from 0; a colleague saved 50 since and the dosen typed 0 again: nothing to send, the colleague's 50 stays
  { name: 'typed back after a save', enters: ['back to base, saved since'], build: (): SheetHistory => ({ weights: ALL_WEIGHTED, rows: [[2, 2, 2, 2, 2]], typed: [at(0, 2, 0, 1, 0)] }) },
  // Began from 0; a colleague saved 50 since and the dosen typed 50: nothing to send
  { name: 'colleague', enters: ['colleague value'], build: (): SheetHistory => ({ weights: ALL_WEIGHTED, rows: [[2, 2, 2, 2, 2]], typed: [at(0, 2, 2, 1, 0)] }) },
  // Began from 0; a colleague saved 50 since and the dosen typed 100: sent with before 0, which the API refuses
  { name: 'stale base', enters: ['sent'], build: (): SheetHistory => ({ weights: ALL_WEIGHTED, rows: [[2, 2, 2, 2, 2]], typed: [at(0, 3, 5, 2, 0)] }) },
  { name: 'hidden', enters: ['hidden column', 'sent'], build: (): SheetHistory => ({ weights: [0, 50, 0, 0, 50], rows: [[-1, 2, -1, -1, 2]], typed: [at(0, 0, 3, 0, -1), at(0, 4, 5, 0, -2)] }) },
  // A row gone from the sheet (moved since) with a refused box: nothing is counted, the edit on row 0 is sent
  { name: 'refused off the sheet', enters: ['refused box off the sheet', 'sent'], build: (): SheetHistory => ({ weights: ALL_WEIGHTED, rows: [[2, 2, 2, 2, 2]], typed: [at(2, 3, -2, 1, -1), at(0, 0, 4, 0, -2)] }) },
  { name: 'refused', enters: ['refused box', 'not on sheet', 'sent'], build: (): SheetHistory => ({ weights: ALL_WEIGHTED, rows: [[2, 2, 2, 2, 2], [-1, -1, -1, -1, -1]], typed: [at(0, 1, -2, 0, -2), at(3, 1, 4, 0, -1), at(1, 4, 1, 0, -2)] }) },
]

const SIMPAN = 'simpan sends exactly the edits'
oracleProperty<SheetHistory, Sent, Sheet>({
  id: 'nilai.simpan',
  law: {
    statement:
      'For every sheet and every set of typed boxes, Simpan sends, row by row, only the boxes of components weighted above 0 whose reading differs both from the base and from the value saved now, each with the base as before, and counts every refused box of those components on rows on the sheet; a weight-0 component, a row not on the sheet (refused boxes included) and a row with nothing changed send nothing.',
    authority: `changedRows; the API's NilaiSheetInput ("only the components sent change; null empties one", NILAI_BERUBAH on a stale before). ${DECISION}`,
    limits: 'Weights 0, 20 or 50; up to 4 rows and 8 typed boxes; scores from a pool of six (0, 0.01, 50, 50.5, 87.5, 100).',
  },
  owns: ['src/lib/nilai.ts#changedRows'],
  histories: { arbitrary: sheetHistory, states: [...SIMPAN_STATES], runs: 150, fixedSeeds: [1], constructed: simpanConstructed },
  resolve: resolveSheet,
  model: expectedSent,
  reached: simpanStates,
  driver: (sheet, observe) => run(observe, 'sent', () => changedRows(sheet.rows, sheet.typed, sheet.weights)),
  check: (_sheet, trace, expected): Verdict => differs('sent', SIMPAN, seen(trace, 'sent'), expected, 'Simpan sends other cells, other values or other befores, or counts refused boxes otherwise') ?? pass,
  calibrations: [{ name: 'before dropped', law: SIMPAN, history: { constructed: 'stale base' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'sent' ? { ...o, value: { rows: [{ enrollmentId: 'e0', scores: { praktik: 100 }, before: {} }], invalid: 0 } } : o)) }],
})

// ---- No throw

const anything = fc.record({ box: boxText, saved: savedScore, sheet: sheetHistory })
type Anything = { box: BoxText; saved: SavedScore; sheet: SheetHistory }
type Inputs = { text: string; saved: number | null; sheet: Sheet }
const NO_THROW = 'no throw'
oracleProperty<Anything, true, Inputs>({
  id: 'nilai.noThrow',
  law: {
    statement: 'For every text, every saved score and every sheet, parseScoreInput, scoreText and changedRows return.',
    authority: `Each returns a value by its type; the sheet calls them on every keystroke and render. ${DECISION}`,
    limits: 'The inputs of the three laws above.',
  },
  owns: ['src/lib/nilai.ts#parseScoreInput', 'src/lib/nilai.ts#scoreText', 'src/lib/nilai.ts#changedRows'],
  histories: {
    arbitrary: anything,
    states: ['returned'],
    runs: 100,
    fixedSeeds: [1],
    constructed: [{ name: 'odd text', enters: ['returned'], build: (b: Anything): Anything => ({ ...b, box: { ...b.box, kind: 1, odd: '\ud800' } }) }],
  },
  resolve: (a) => ({ text: render(a.box), saved: a.saved.empty ? null : a.saved.hundredths / 100, sheet: resolveSheet(a.sheet) }),
  model: () => true,
  reached: () => ['returned'],
  driver: (inputs, observe) => {
    run(observe, 'read', () => parseScoreInput(inputs.text))
    run(observe, 'shows', () => scoreText(inputs.saved))
    run(observe, 'sent', () => changedRows(inputs.sheet.rows, inputs.sheet.typed, inputs.sheet.weights))
  },
  check: (_inputs, trace): Verdict => {
    const thrown = trace.find((o) => typeof o.value === 'object' && o.value !== null && 'error' in o.value)
    return thrown ? differs(thrown.checkpoint, NO_THROW, thrown.value, 'a returned value', 'a call threw') ?? pass : pass
  },
  calibrations: [{ name: 'a thrown read', law: NO_THROW, history: { constructed: 'odd text' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'read' ? { ...o, value: { error: 'TypeError' } } : o)) }],
})
