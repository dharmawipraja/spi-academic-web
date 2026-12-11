/*
This oracle owns how a list page reads its search text from the URL: the `q` a list route ends with after the router's
`parseSearch` and the list schema (`listSearchShape`). It owns `parseSearch` in `src/lib/router-search.ts`.

```ts
// typed by hand, or pasted from chat
'/manajemen/mahasiswa?q=2024001'        // → q '2024001': the NIM, not a number the list drops
'/manajemen/mahasiswa?q=true'           // → q 'true'
'/manajemen/mahasiswa?q=Ayu%20Lestari'  // → q 'Ayu Lestari'
// written by the app (stringifySearch quotes text that looks like JSON)
'/manajemen/mahasiswa?q=%222024001%22'  // → q '2024001'
'/manajemen/mahasiswa?page=2&q=2024001' // → page 2, as before
```

Why does a NIM typed into the address bar show the whole list? The router reads every search value as JSON when it
can, so a plain `2024001` arrives as the number 2024001, `true` as a boolean and `[1]` as an array, and the list
schema, which wants text, drops it. The app's own links never meet this: its writer quotes such text
(`?q=%222024001%22`), which reads back as the string. Two writers, then: the app, whose quoted form must keep working,
and a person, who types the text plain.

The laws. Search text: for every text a list search can hold, the `q` a list page reads back is that text, whether the
app wrote the URL or a person typed `?q=` and the text, URL-encoded. Other filters: for every URL, every key but `q`
reads exactly as the router's default reader reads it, so `page=2` is still the number 2 and `status=["training"]`
still a list. Authority for both: `src/lib/list-search.ts`, whose list state lives in the URL "so a refresh, the back
button and a shared link keep them"; decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11.

When the first law breaks, a staff member who pastes a NIM link sees the whole list and an empty search box, with
nothing saying why.

How the oracle knows. A history is a text (free text, a number, or one of the JSON-looking words a person might type),
a writer, and other filters. `resolve` builds the URL the way that writer does: the app through `stringifySearch`, a
person as `?q=` plus `encodeURIComponent(text)` after the other filters. The driver runs the real `parseSearch` and
the list schema and records `q` and the other keys. The model for `q` is the text itself; for the other keys it is the
router's documented default reader, which this oracle does not own.

Limits. A person who types the text in JSON's own string form (`?q="Budi"`, quotes included) gets the text inside the
quotes, since that is exactly what the app writes. A repeated `q` (`?q=a&q=b`) is outside these laws. Lone surrogates
cannot be URL-encoded and are not generated.
*/
import fc from 'fast-check'
import { defaultParseSearch, defaultStringifySearch } from '@tanstack/react-router'
import { differs, oracleProperty, pass } from '@tanstack/oracles'
import type { Observation, Verdict } from '@tanstack/oracles'
import { z } from 'zod'
import { listSearchShape } from './list-search'
import { parseSearch, stringifySearch } from './router-search'

// Words a person might type that JSON reads as something other than text
const LOOKS_LIKE_JSON = ['true', 'false', 'null', '1e3', '1.50', '-0', '[1]', '{"a":1}', '"quoted"', ' 2024001', '2024001 ', '', '0812', 'Budi'] as const

type History = {
  text: { kind: number; s: string; n: number; c: string }
  writer: 'typed' | 'app'
  page: number | null
  status: string[] | null
}
type Plan = { text: string; writer: 'typed' | 'app'; href: string }

const arbitrary = fc.record({
  // kind 0: free text, 1: a number such as a NIM, 2: a JSON-looking word
  text: fc.record({ kind: fc.integer({ min: 0, max: 2 }), s: fc.string({ unit: 'binary', maxLength: 12 }), n: fc.integer({ min: -1, max: 99_999_999 }), c: fc.constantFrom(...LOOKS_LIKE_JSON) }),
  writer: fc.constantFrom<'typed' | 'app'>('typed', 'app'),
  page: fc.option(fc.integer({ min: 1, max: 5 })),
  status: fc.option(fc.uniqueArray(fc.constantFrom('training', 'in_house'), { minLength: 1, maxLength: 2 })),
})

const textOf = (t: History['text']) => (t.kind === 0 ? t.s : t.kind === 1 ? String(t.n) : t.c)

function resolve(h: History): Plan {
  const text = textOf(h.text)
  const others = { ...(h.page === null ? {} : { page: h.page }), ...(h.status === null ? {} : { status: h.status }) }
  if (h.writer === 'app') return { text, writer: h.writer, href: stringifySearch({ ...others, q: text }) }
  // A person keeps the link's other filters and types the search plain
  const rest = defaultStringifySearch(others)
  return { text, writer: h.writer, href: `${rest || '?'}${rest ? '&' : ''}q=${encodeURIComponent(text)}` }
}

// The text in JSON's own string form ("Budi", quotes included) is the app's quoted form, so it reads as its content
function expectedText(plan: Plan): string {
  if (plan.writer === 'app') return plan.text
  try {
    const parsed: unknown = JSON.parse(plan.text)
    return typeof parsed === 'string' ? parsed : plan.text
  } catch {
    return plan.text
  }
}

const listSchema = z.object(listSearchShape)
const seen = (trace: ReadonlyArray<Observation>, checkpoint: string) => trace.find((o) => o.checkpoint === checkpoint)?.value
const withoutQ = (search: Record<string, unknown>) => Object.fromEntries(Object.entries(search).filter(([k]) => k !== 'q'))

function drive(plan: Plan, observe: (checkpoint: string, value: unknown) => void) {
  try {
    const search = parseSearch(plan.href) as Record<string, unknown>
    observe('q', listSchema.parse(search).q ?? { dropped: true })
    observe('others', withoutQ(search))
  } catch (error) {
    observe('q', { error: String(error) })
    observe('others', { error: String(error) })
  }
}

const kindOf = (plan: Plan) => {
  let parsed: unknown = plan.text
  try {
    parsed = JSON.parse(plan.text)
  } catch {
    return 'text'
  }
  return typeof parsed
}
const reached = (plan: Plan) => [`${plan.writer}, ${kindOf(plan) === 'text' ? 'plain text' : `JSON ${kindOf(plan)}`}`]
const STATES = ['typed, JSON number', 'typed, JSON boolean', 'typed, JSON object', 'typed, JSON string', 'typed, plain text', 'app, JSON number', 'app, plain text'] as const
const MEASURED = ['app, JSON boolean', 'app, JSON object', 'app, JSON string'] as const

const constructed = [
  // A NIM pasted from chat, beside a page number the link already had
  { name: 'typed NIM', enters: ['typed, JSON number'], build: (b: History): History => ({ ...b, writer: 'typed', page: 2, text: { ...b.text, kind: 1, n: 2_024_001 } }) },
  { name: 'typed true', enters: ['typed, JSON boolean'], build: (b: History): History => ({ ...b, writer: 'typed', text: { ...b.text, kind: 2, c: 'true' } }) },
  { name: 'typed list', enters: ['typed, JSON object'], build: (b: History): History => ({ ...b, writer: 'typed', text: { ...b.text, kind: 2, c: '[1]' } }) },
  { name: 'typed quotes', enters: ['typed, JSON string'], build: (b: History): History => ({ ...b, writer: 'typed', text: { ...b.text, kind: 2, c: '"quoted"' } }) },
  { name: 'typed name', enters: ['typed, plain text'], build: (b: History): History => ({ ...b, writer: 'typed', text: { ...b.text, kind: 2, c: 'Budi' } }) },
  { name: 'app NIM', enters: ['app, JSON number'], build: (b: History): History => ({ ...b, writer: 'app', status: ['training'], text: { ...b.text, kind: 1, n: 2_024_001 } }) },
  { name: 'app name', enters: ['app, plain text'], build: (b: History): History => ({ ...b, writer: 'app', text: { ...b.text, kind: 2, c: 'Budi' } }) },
]

const SEARCH_TEXT = 'search text'
oracleProperty<History, string, Plan>({
  id: 'routerSearch.q',
  law: {
    statement:
      'For every text a list search can hold, the q a list page reads back (parseSearch, then listSearchShape) is that text, whether the app wrote the URL (stringifySearch) or a person typed ?q= and the text, URL-encoded.',
    authority:
      'src/lib/list-search.ts: list state lives in the URL "so a refresh, the back button and a shared link keep them". Decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11.',
    limits: 'Text typed in JSON string form ("Budi", quotes included) reads as its content, as the app writes it. A repeated q is outside the law. No lone surrogates; texts up to 12 characters, numbers up to 99999999.',
  },
  owns: ['src/lib/router-search.ts#parseSearch'],
  histories: { arbitrary, states: [...STATES], measured: [...MEASURED], runs: 100, fixedSeeds: [1], constructed },
  resolve,
  model: expectedText,
  reached,
  driver: drive,
  check: (_plan, observations, expected): Verdict => differs('q', SEARCH_TEXT, seen(observations, 'q'), expected, 'the list reads back other text than was written, or drops it') ?? pass,
  calibrations: [{ name: 'the NIM dropped', law: SEARCH_TEXT, history: { constructed: 'typed NIM' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'q' ? { ...o, value: { dropped: true } } : o)) }],
})

const OTHER_FILTERS = 'other filters'
oracleProperty<History, Record<string, unknown>, Plan>({
  id: 'routerSearch.others',
  law: {
    statement: 'For every list URL, every key but q reads exactly as the router\'s default reader (defaultParseSearch) reads it.',
    authority: 'src/lib/list-search.ts (filters, sort and page live in the URL); TanStack Router\'s default search parsing. Decision by dharmawipraja (GitHub dharmawipraja), 2026-12-11: other filters are unaffected.',
    limits: 'Other keys are page and status as the app writes them.',
  },
  owns: ['src/lib/router-search.ts#parseSearch'],
  histories: { arbitrary, states: [...STATES], measured: [...MEASURED], runs: 100, fixedSeeds: [1], constructed },
  resolve,
  model: (plan) => withoutQ(defaultParseSearch(plan.href) as Record<string, unknown>),
  reached,
  driver: drive,
  check: (_plan, observations, expected): Verdict => differs('others', OTHER_FILTERS, seen(observations, 'others'), expected, 'a filter other than q reads differently') ?? pass,
  calibrations: [{ name: 'the page lost', law: OTHER_FILTERS, history: { constructed: 'typed NIM' }, corrupt: (trace) => trace.map((o) => (o.checkpoint === 'others' ? { ...o, value: withoutQ({ ...(o.value as Record<string, unknown>), page: undefined }) } : o)) }],
})
