// Pins what the Kelas page shows and sends, so its refactor keeps it. The page renders to static HTML (react-dom/server):
// the test has no DOM, so the router, React Query, the shadcn Tabs, Select and menu, sonner and the sibling screens are
// stand-ins that print what they were given. A dialog that opens on a click (Keluarkan, the off-proposal question) needs
// state a static render can't reach: lib/kelas-plan.test.ts covers when the page asks and what the question says, and
// Keluarkan's request and toasts are checked here through its mutation.
import { isValidElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { components } from '@/lib/api/schema'

type Cohort = components['schemas']['Cohort']
type Term = components['schemas']['Term']
type PlanRow = components['schemas']['ClassPlanRow']
type Offering = components['schemas']['ClassOffering']
type Student = components['schemas']['StudentSummary']
type QueryState = { data?: unknown; isLoading?: boolean; isError?: boolean }
type Recorded = { label: string; onClick?: () => void; disabled: boolean }

const h = vi.hoisted(() => ({
  search: {} as Record<string, unknown>,
  roles: ['staf_akademik'] as string[],
  navigate: vi.fn(),
  queries: new Map<string, QueryState>(),
  queryCalls: [] as { key: string; enabled: boolean; queryFn: () => Promise<unknown> }[],
  mutations: [] as { options: Record<string, (...a: never[]) => unknown>; mutate: ReturnType<typeof vi.fn> }[],
  invalidate: vi.fn(),
  buttons: [] as Recorded[],
  items: [] as { label: string; onSelect?: () => void; disabled: boolean }[],
  selects: [] as { label?: string; value: string; onValueChange: (v: string) => void }[],
  tabs: [] as { value: string; onValueChange: (v: string) => void }[],
  // The path of the request whose mutation is running (each mutation is told apart by its request)
  pending: '',
  api: { GET: vi.fn(), POST: vi.fn(), PATCH: vi.fn() },
  toast: { success: vi.fn(), error: vi.fn() },
}))

// The text inside a React node, for a recorded button's label
const textOf = (n: ReactNode): string => {
  if (n == null || typeof n === 'boolean') return ''
  if (typeof n === 'string' || typeof n === 'number') return String(n)
  if (Array.isArray(n)) return n.map(textOf).join('')
  if (isValidElement<{ children?: ReactNode }>(n)) return textOf(n.props.children)
  return ''
}
const labelIn = (n: ReactNode): string | undefined => {
  if (Array.isArray(n)) return n.map(labelIn).find(Boolean)
  if (!isValidElement<{ 'aria-label'?: string; children?: ReactNode }>(n)) return undefined
  return n.props['aria-label'] ?? labelIn(n.props.children)
}

vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<object>()),
  getRouteApi: () => ({ useSearch: () => h.search, useNavigate: () => h.navigate, useRouteContext: () => ({ me: { roles: h.roles } }) }),
  Link: (p: { to: string; params?: object; search?: object; hash?: string; children?: ReactNode }) => (
    <a href={p.to} data-to={p.to} data-params={p.params && JSON.stringify(p.params)} data-search={p.search && JSON.stringify(p.search)} data-hash={p.hash}>
      {p.children}
    </a>
  ),
}))
vi.mock('@tanstack/react-query', async (orig) => ({
  ...(await orig<object>()),
  useQueryClient: () => ({ invalidateQueries: h.invalidate }),
  useQuery: (o: { queryKey: unknown[]; enabled?: boolean; queryFn: () => Promise<unknown> }) => {
    const key = JSON.stringify(o.queryKey)
    h.queryCalls.push({ key, enabled: o.enabled !== false, queryFn: o.queryFn })
    if (o.enabled === false) return { data: undefined, isLoading: false, isError: false }
    const s = h.queries.get(key)
    if (!s) throw new Error(`no fixture for query ${key}`)
    return { isLoading: false, isError: false, ...s }
  },
  useMutation: (options: Record<string, (...a: never[]) => unknown>) => {
    const m = { options, mutate: vi.fn(), isPending: !!h.pending && String(options.mutationFn).includes(h.pending) }
    h.mutations.push(m)
    return m
  },
}))
vi.mock('sonner', async (orig) => ({ ...(await orig<object>()), toast: h.toast }))
vi.mock('@/lib/api/client', async (orig) => ({ ...(await orig<object>()), api: h.api }))
vi.mock('@/components/ui/button', () => ({
  Button: ({ asChild, children, onClick, disabled, ...rest }: { asChild?: boolean; children?: ReactNode; onClick?: () => void; disabled?: boolean; [k: string]: unknown }) => {
    if (asChild) return children
    h.buttons.push({ label: textOf(children), onClick, disabled: !!disabled })
    return (
      <button disabled={disabled} aria-label={rest['aria-label'] as string | undefined}>
        {children}
      </button>
    )
  },
}))
vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children?: ReactNode }) => {
    h.tabs.push({ value, onValueChange })
    return <div data-tabs={value}>{children}</div>
  },
  TabsList: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  TabsTrigger: ({ value, children }: { value: string; children?: ReactNode }) => <span data-trigger={value}>{children}</span>,
  TabsContent: ({ value, children }: { value: string; children?: ReactNode }) => <section data-panel={value}>{children}</section>,
}))
vi.mock('@/components/ui/select', () => ({
  Select: ({ value, onValueChange, children }: { value: string; onValueChange: (v: string) => void; children?: ReactNode }) => {
    h.selects.push({ label: labelIn(children), value, onValueChange })
    return <div data-select={value}>{children}</div>
  },
  SelectTrigger: ({ children }: { children?: ReactNode }) => <>{children}</>,
  SelectValue: () => null,
  SelectContent: ({ children }: { children?: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children?: ReactNode }) => <option value={value}>{children}</option>,
}))
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children?: ReactNode }) => <div data-menu="">{children}</div>,
  DropdownMenuTrigger: ({ children }: { children?: ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children }: { children?: ReactNode }) => <ul>{children}</ul>,
  DropdownMenuSeparator: () => <hr />,
  DropdownMenuItem: ({ asChild, children, onSelect, disabled, variant }: { asChild?: boolean; children?: ReactNode; onSelect?: () => void; disabled?: boolean; variant?: string }) => {
    if (!asChild) h.items.push({ label: textOf(children), onSelect, disabled: !!disabled })
    return (
      <li data-item={variant ?? ''} data-disabled={disabled ? 'true' : undefined}>
        {children}
      </li>
    )
  },
}))
vi.mock('@/components/confirm-dialog', () => ({
  ConfirmDialog: (p: { title: string; description: string }) => <div data-confirm={p.title}>{p.description}</div>,
}))
vi.mock('./add-to-kelas-dialog', () => ({ AddToKelasDialog: () => <div data-stub="add-to-kelas" /> }))
vi.mock('./kelas-absensi', () => ({
  KelasAbsensi: (p: { cohortId: string; termId: string }) => <div data-stub="absensi" data-cohort={p.cohortId} data-term={p.termId} />,
}))
vi.mock('@/features/offerings/kelas-timetable', () => ({
  KelasTimetable: (p: { offerings: Offering[]; entries: unknown[] }) => <div data-stub="timetable" data-offerings={p.offerings.map((o) => o.id).join(',')} data-entries={p.entries.length} />,
}))

const { KelasPage } = await import('./kelas-page')

// Fixtures: one kelas k1 of jurusan j1, three terms (t0 closed, t1 running, t2 next)
const term = (id: string, o: Partial<Term>): Term => ({ id, academicYear: 2026, kind: 'ganjil', name: id, isActive: false, startsOn: null, endsOn: null, closed: false, ...o })
const T0 = term('t0', { academicYear: 2025, kind: 'genap', name: '2025/2026 Genap', closed: true })
const T1 = term('t1', { name: '2026/2027 Ganjil', isActive: true })
const T2 = term('t2', { kind: 'genap', name: '2026/2027 Genap' })
const TERMS = [T2, T1, T0]
const cohort = (o: Partial<Cohort> = {}): Cohort => ({
  id: 'k1',
  jurusan: { id: 'j1', code: 'HK', name: 'Hotel Kitchen' },
  programs: ['d1', 'd3'],
  graduateCount: 0,
  intakeYear: 2025,
  intakeWave: 'reguler',
  label: 'A',
  currentSemester: 3,
  hasClasses: true,
  studentCount: 10,
  inHouseCount: 8,
  name: 'HK 2025 A',
  ...o,
})
const row = (o: Partial<PlanRow> = {}): PlanRow => ({
  cohort: { id: 'k1', name: 'HK 2025 A' },
  programs: ['d1', 'd3'],
  emptyPrograms: [],
  cutiPrograms: [],
  activeStudents: 8,
  trainingStudents: 0,
  currentSemester: 3,
  proposedSemester: 3,
  intakeSemester: 3,
  maxSemester: 6,
  generated: false,
  jurusanId: 'j1',
  missingCourses: 0,
  packageCourses: 5,
  existingClasses: 0,
  bySemester: [],
  ...o,
})
const offering = (id: string, o: Partial<Offering> = {}): Offering => ({
  id,
  term: { id: 't1', name: '2026/2027 Ganjil' },
  semester: 3,
  cohort: { id: 'k1', name: 'HK 2025 A' },
  course: { id: `c-${id}`, code: `MK${id}`, name: `Mata kuliah ${id}`, sks: 3 },
  lecturers: [{ id: 'l1', name: 'Bu Ani' }],
  slots: [{ day: 1, startsAt: '08:00', endsAt: '09:40', room: 'R1', roomId: 'r1' }],
  studentCount: 20,
  leftCount: 0,
  nilaiComplete: 0,
  nilaiTotal: 0,
  cancelled: false,
  termClosed: false,
  ...o,
})
const student = (id: string, name: string, nim: string, level: Student['level'], status: Student['status']) => ({ id, name, nim, level, status }) as Student

// Sets the fixtures of one render: the kelas, the terms, the plan row (null: plan loaded, kelas not in it), the classes
// and the students. A query given as { isLoading } or { isError } is in that state instead.
function given(o: {
  cohorts?: Cohort[] | QueryState
  terms?: Term[] | QueryState
  termId?: string
  plan?: PlanRow | null | QueryState
  offerings?: Offering[] | QueryState
  packages?: unknown[]
  students?: Student[] | QueryState
}) {
  const state = (v: unknown, data: (x: never) => unknown): QueryState => (Array.isArray(v) || v === null || (typeof v === 'object' && 'cohort' in v) ? { data: data(v as never) } : (v as QueryState))
  h.queries.set('["cohorts","kelas-page"]', state(o.cohorts ?? [cohort()], (items: Cohort[]) => ({ items, total: items.length })))
  h.queries.set('["terms","all"]', state(o.terms ?? TERMS, (items: Term[]) => ({ items, total: items.length })))
  const termId = o.termId ?? 't1'
  h.queries.set(`["class-offerings","plan","${termId}"]`, state(o.plan === undefined ? row() : o.plan, (r: PlanRow | null) => ({ items: r ? [r] : [] })))
  h.queries.set(`["class-offerings","${termId}","kelas","k1"]`, state(o.offerings ?? [], (x: Offering[]) => x))
  h.queries.set('["curriculum-packages","jurusan","j1"]', { data: o.packages ?? [] })
  h.queries.set('["students","kelas","k1"]', state(o.students ?? [], (items: Student[]) => ({ items, total: items.length })))
}

let html = ''
function render() {
  h.buttons.length = h.items.length = h.selects.length = h.tabs.length = h.mutations.length = h.queryCalls.length = 0
  html = renderToStaticMarkup(<KelasPage id="k1" />)
  return html
}
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const text = (s = html) => decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const panel = (value: string) => {
  const m = html.match(new RegExp(`<section data-panel="${value}">([\\s\\S]*?)</section>`))
  return m ? m[1]! : null
}
// Each link as "to params search #hash: text", so a test reads where it goes
const links = (s = html) =>
  [...s.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attrs, inner]) => {
    const at = (n: string) => decode(attrs!.match(new RegExp(`${n}="([^"]*)"`))?.[1] ?? '')
    return [at('data-to'), at('data-params'), at('data-search'), at('data-hash') && `#${at('data-hash')}`].filter(Boolean).join(' ') + `: ${text(inner)}`
  })
const button = (label: string) => {
  const b = h.buttons.find((x) => x.label === label)
  if (!b) throw new Error(`no button ${label}: ${h.buttons.map((x) => x.label).join(' | ')}`)
  return b
}
// The recorded mutation whose request goes to this path
async function mutation(method: 'POST' | 'PATCH', path: string, arg: unknown) {
  for (const m of h.mutations) {
    h.api[method].mockClear()
    h.api[method].mockResolvedValue({ data: {}, response: { ok: true } })
    await m.options.mutationFn!(arg as never)
    if (h.api[method].mock.calls[0]?.[0] === path) return { ...m, request: h.api[method].mock.calls[0] }
  }
  throw new Error(`no mutation for ${method} ${path}`)
}

beforeEach(() => {
  h.search = {}
  h.roles = ['staf_akademik']
  h.pending = ''
  h.queries.clear()
  vi.clearAllMocks()
})

describe('loading and a missing kelas', () => {
  it('waits for the kelas list and the terms', () => {
    given({ cohorts: { isLoading: true } })
    expect(text(render())).toBe('Memuat...')
    given({ terms: { isLoading: true } })
    expect(text(render())).toBe('Memuat...')
  })

  it('says the kelas is not there, or that its list failed, with a way back', () => {
    given({ cohorts: [] })
    expect(text(render())).toBe('Kelas tidak ditemukan Kembali ke Kelas')
    expect(links()).toEqual(['/manajemen/kelas: Kembali ke Kelas'])
    given({ cohorts: { isError: true } })
    expect(text(render())).toBe('Gagal memuat kelas. Kembali ke Kelas')
  })
})

describe('header', () => {
  it('names the kelas, its programs, intake and this term’s semester, and offers every term', () => {
    given({ offerings: [offering('o1', { semester: 4 })] })
    render()
    expect(text(html.slice(0, html.indexOf('<div data-tabs')))).toBe('Kelas HK 2025 A Hotel Kitchen · D1, D3 · masuk 2025 · sekarang semester ke-4 (2026/2027 Ganjil) 2026/2027 Genap 2026/2027 Ganjil 2025/2026 Genap')
    expect(h.selects[0]).toMatchObject({ label: 'Semester', value: 't1' })
    h.selects[0]!.onValueChange('t2')
    const nav = h.navigate.mock.calls[0]![0] as { search: (p: object) => object; replace: boolean }
    expect(nav.replace).toBe(true)
    expect(nav.search({ tab: 'jadwal' })).toEqual({ tab: 'jadwal', termId: 't2' })
  })

  it('takes the semester from the plan, then from the kelas; says Non-reguler and "sekarang" only for the running term', () => {
    given({ termId: 't2', plan: row({ proposedSemester: 5 }), cohorts: [cohort({ intakeWave: 'non_reguler' })] })
    h.search = { termId: 't2' }
    render()
    expect(text()).toContain('masuk 2025 Non-reguler · semester ke-5 (2026/2027 Genap)')
    given({ plan: null })
    h.search = {}
    render()
    expect(text()).toContain('sekarang semester ke-3 (2026/2027 Ganjil)')
  })

  it('without a term ?termId names, picks the running one, else the first', () => {
    given({ terms: [T2, T0] })
    h.search = { termId: 'nope' }
    h.queries.set('["class-offerings","plan","t2"]', { data: { items: [] } })
    h.queries.set('["class-offerings","t2","kelas","k1"]', { data: [] })
    render()
    expect(h.selects[0]!.value).toBe('t2')
  })

  it('says why a closed term can only be looked at, and offers no Buat kelas kuliah there', () => {
    given({ termId: 't0', plan: row() })
    h.search = { termId: 't0' }
    render()
    expect(text()).toContain('2025/2026 Genap sudah lewat, jadi hanya bisa dilihat.')
    expect(h.buttons.map((b) => b.label)).not.toContain('Buat kelas kuliah dari kurikulum')
  })
})

describe('tabs', () => {
  it('counts the live classes and the students; Rekap absensi is for Staf Akademik only', () => {
    given({ offerings: [offering('o1'), offering('o2', { cancelled: true })], students: [student('s1', 'Ayu', '001', 'd1', 'in_house')] })
    h.search = { tab: 'rekap-absensi' }
    render()
    expect(h.tabs[0]!.value).toBe('rekap-absensi')
    expect([...html.matchAll(/data-trigger="([^"]+)">([^<]*)/g)].map((m) => `${m[1]}: ${decode(m[2]!)}`)).toEqual([
      'mata-kuliah: Kelas kuliah (1)',
      'mahasiswa: Mahasiswa (1)',
      'jadwal: Jadwal mingguan',
      'rekap-absensi: Rekap absensi',
    ])
    expect(panel('rekap-absensi')).toBe('<div data-stub="absensi" data-cohort="k1" data-term="t1"></div>')
    h.tabs[0]!.onValueChange('jadwal')
    const nav = h.navigate.mock.calls[0]![0] as { search: (p: object) => object; replace: boolean }
    expect([nav.replace, nav.search({ termId: 't1' })]).toEqual([true, { termId: 't1', tab: 'jadwal' }])

    // No rekap without a term
    given({ terms: [] })
    render()
    expect(panel('rekap-absensi')).toBeNull()

    given({})
    h.roles = ['pimpinan']
    render()
    expect(h.tabs[0]!.value).toBe('mata-kuliah')
    expect(html).not.toContain('rekap-absensi')
  })

  it('shows Kelas kuliah first, and the student count only once the students are in', () => {
    given({ students: { isLoading: true } })
    render()
    expect(h.tabs[0]!.value).toBe('mata-kuliah')
    expect(html).toContain('data-trigger="mahasiswa">Mahasiswa</span>')
  })
})

describe('Buat kelas kuliah', () => {
  const AUTO_JOIN = 'Mahasiswa otomatis ikut kelas kuliah di kelasnya, tidak perlu dimasukkan satu per satu.'

  it('runs for the proposed semester, offering the semesters with kuliah for the kelas’s programs', async () => {
    given({})
    render()
    const p = text(panel('mata-kuliah')!)
    expect(p.startsWith(AUTO_JOIN)).toBe(true)
    expect(h.selects[1]).toMatchObject({ label: 'Semester kelas kuliah', value: '3' })
    expect([...panel('mata-kuliah')!.matchAll(/<option value="(\d+)">([^<]*)/g)].map((m) => m[2])).toEqual(['Semester 1', 'Semester 2', 'Semester 3', 'Semester 5'])
    expect(button('Buat kelas kuliah dari kurikulum').disabled).toBe(false)
    expect(p).not.toContain('Menurut tahun masuknya')
    button('Buat kelas kuliah dari kurikulum').onClick!()
    const generate = await mutation('POST', '/api/class-offerings/generate', 3)
    expect(generate.mutate).toHaveBeenCalledWith(3)
    expect(generate.request[1]).toEqual({ body: { termId: 't1', cohorts: [{ cohortId: 'k1', semester: 3 }] } })

    generate.options.onSuccess!({ items: [{ cohort: { id: 'k1', name: 'HK 2025 A' }, semester: 3, offeringsCreated: 4, enrollmentsCreated: 0, skipped: null }] } as never)
    expect(h.invalidate.mock.calls).toEqual([[{ queryKey: ['class-offerings'] }], [{ queryKey: ['cohorts'] }]])
    expect(h.toast.success).toHaveBeenCalledWith('1 kelas: 4 kelas kuliah dibuat')
    generate.options.onSuccess!({ items: [{ cohort: { id: 'k1', name: 'HK 2025 A' }, semester: 3, offeringsCreated: 0, enrollmentsCreated: 0, skipped: 'kosong' }] } as never)
    expect(h.toast.error).toHaveBeenCalledWith('HK 2025 A: kosong', { className: 'whitespace-pre-line' })
    generate.options.onError!(new Error('Gagal') as never)
    expect(h.toast.error).toHaveBeenLastCalledWith('Gagal')
  })

  it('says when the intake reaches another semester; no picker without In house programs', () => {
    given({ plan: row({ intakeSemester: 4 }) })
    render()
    expect(text(panel('mata-kuliah')!)).toContain('Menurut tahun masuknya, kelas ini sekarang di semester 4, bukan 3.')
    given({ plan: row({ programs: [], packageCourses: 0 }) })
    render()
    expect(h.selects.map((s) => s.label)).toEqual(['Semester'])
    expect(button('Buat kelas kuliah dari kurikulum').disabled).toBe(true)
  })

  it('is not offered once generated, nor with no In house student', () => {
    given({ plan: row({ generated: true }), offerings: [offering('o1')] })
    render()
    expect(h.buttons.map((b) => b.label)).not.toContain('Buat kelas kuliah dari kurikulum')
    given({ cohorts: [cohort({ inHouseCount: 0 })] })
    render()
    expect(h.buttons.map((b) => b.label)).not.toContain('Buat kelas kuliah dari kurikulum')
  })

  it('for a kelas whose classes were all cancelled, waits for another semester', () => {
    given({ plan: row({ generated: true }), offerings: [offering('o1', { cancelled: true })] })
    render()
    expect(button('Buat kelas kuliah dari kurikulum').disabled).toBe(true)
    expect(text(panel('mata-kuliah')!)).toContain('Semua kelas kuliahnya dibatalkan. Pilih semester lain untuk membuat yang baru, atau Pulihkan kelas kuliahnya.')
    // Not while the classes are still loading: they decide whether it was reopened
    given({ plan: row({ generated: true }), offerings: { isLoading: true } })
    render()
    expect(h.buttons.map((b) => b.label)).not.toContain('Buat kelas kuliah dari kurikulum')
    // The note only when that semester could run, and no intake note for a kelas that had classes
    given({ plan: row({ generated: true, packageCourses: 0, intakeSemester: 4 }), offerings: [offering('o1', { cancelled: true })] })
    render()
    expect(text(panel('mata-kuliah')!)).not.toContain('Semua kelas kuliahnya dibatalkan.')
    expect(text(panel('mata-kuliah')!)).not.toContain('Menurut tahun masuknya')
  })

  it('disables its buttons while it runs, and Pulihkan while a restore runs', () => {
    given({ plan: row({ intakeSemester: 3 }) })
    h.pending = '/generate'
    render()
    expect(button('Buat kelas kuliah dari kurikulum').disabled).toBe(true)
    given({ plan: row({ generated: true, missingCourses: 1 }), offerings: [offering('o1'), offering('o2', { cancelled: true })] })
    render()
    expect([button('Tambahkan yang baru').disabled, h.items[0]!.disabled]).toEqual([true, false])
    h.pending = '/restore'
    render()
    expect([button('Tambahkan yang baru').disabled, h.items[0]!.disabled]).toEqual([false, true])
  })

  it('adds the kurikulum’s new mata kuliah to a generated kelas', async () => {
    given({ plan: row({ generated: true, missingCourses: 2 }), offerings: [offering('o1')] })
    render()
    expect(text(panel('mata-kuliah')!)).toContain('2 mata kuliah kurikulum belum punya kelas kuliah di kelas ini. Tambahkan yang baru')
    button('Tambahkan yang baru').onClick!()
    expect((await mutation('POST', '/api/class-offerings/generate', 3)).mutate).toHaveBeenCalledWith(3)
    // Not before the kelas has had its classes made
    given({ plan: row({ missingCourses: 2 }) })
    render()
    expect(h.buttons.map((b) => b.label)).not.toContain('Tambahkan yang baru')
  })

  it('before any term runs, sends staff to start one first', () => {
    given({ terms: [T2, T0], termId: 't2' })
    h.search = { termId: 't2' }
    render()
    expect(text(panel('mata-kuliah')!)).toContain('Belum ada semester yang berjalan. Mulai semester ini dulu, lalu buat kelas kuliahnya. Ke halaman Siapkan')
    expect(links(panel('mata-kuliah')!)).toContain('/manajemen/semester/$id {"id":"t2"}: Ke halaman Siapkan')
    // Starting the term comes first, so no reason about the kurikulum
    given({ terms: [T2, T0], termId: 't2', plan: row({ packageCourses: 0, emptyPrograms: ['d3'] }) })
    render()
    expect(text(panel('mata-kuliah')!)).not.toContain('masih kosong')
    given({ terms: [T2, T0], termId: 't2' })
    render()
    expect(h.buttons.map((b) => b.label)).not.toContain('Buat kelas kuliah dari kurikulum')
    // The same for a generated kelas with missing mata kuliah; nothing for one that has them all
    given({ terms: [T2, T0], termId: 't2', plan: row({ generated: true, missingCourses: 1 }), offerings: [offering('o1')] })
    render()
    expect(text(panel('mata-kuliah')!)).toContain('Belum ada semester yang berjalan.')
    expect(h.buttons.map((b) => b.label)).not.toContain('Tambahkan yang baru')
    given({ terms: [T2, T0], termId: 't2', plan: row({ generated: true }), offerings: [offering('o1')] })
    render()
    expect(text(panel('mata-kuliah')!)).not.toContain('Belum ada semester yang berjalan.')
  })

  it('says a kelas left out of the plan starts after this term', () => {
    given({ plan: null, cohorts: [cohort({ intakeYear: 2027 })] })
    render()
    expect(text(panel('mata-kuliah')!)).toContain('Kelas ini baru mulai kuliah di Ganjil 2027/2028, setelah semester ini. Kelas kuliahnya dibuat di semester itu.')
    given({ plan: { isLoading: true }, cohorts: [cohort({ intakeYear: 2027 })] })
    render()
    expect(text(panel('mata-kuliah')!)).not.toContain('baru mulai kuliah')
  })

  it('says why a kelas with no classes gets none, with a way to fill an empty kurikulum', () => {
    given({ plan: row({ packageCourses: 0, emptyPrograms: ['d3', 'd1'] }) })
    render()
    expect(text(panel('mata-kuliah')!)).toContain('Kelas kuliah belum bisa dibuat: kurikulum semester 3 untuk program kelas ini masih kosong. Isi kurikulumnya')
    expect(links(panel('mata-kuliah')!)).toContain('/manajemen/kurikulum {"jurusanId":"j1","level":"d3"} #semester-3: Isi kurikulumnya')
    given({ cohorts: [cohort({ studentCount: 0, inHouseCount: 0 })], plan: null })
    render()
    expect(text(panel('mata-kuliah')!)).toContain('Kelas ini belum punya mahasiswa. Tambahkan mahasiswanya di tab Mahasiswa, lalu buat kelas kuliahnya.')
    expect(links(panel('mata-kuliah')!)).not.toContain('Isi kurikulumnya')
    // With no one In house, the reason is that, and filling the kurikulum would not help
    given({ cohorts: [cohort({ inHouseCount: 0 })], plan: row({ packageCourses: 0, emptyPrograms: ['d3'] }) })
    render()
    expect(text(panel('mata-kuliah')!)).toContain('tidak ada mahasiswanya yang In house')
    expect(links(panel('mata-kuliah')!).join()).not.toContain('Isi kurikulumnya')
    // Not once the kelas has classes
    given({ plan: row({ packageCourses: 0 }), offerings: [offering('o1')] })
    render()
    expect(text(panel('mata-kuliah')!)).not.toMatch(/Kelas kuliah (belum bisa|tidak) dibuat/)
    // An empty kurikulum with no program named empty has no link to fill it
    given({ plan: row({ packageCourses: 0, emptyPrograms: [] }), cohorts: [cohort({ programs: ['d3'] })] })
    render()
    expect(text(panel('mata-kuliah')!)).toMatch(/Kelas kuliah (belum bisa|tidak) dibuat/)
    expect(links(panel('mata-kuliah')!).join()).not.toContain('Isi kurikulumnya')
  })
})

describe('Kelas kuliah list', () => {
  it('shows each state of the list', () => {
    const states: [Parameters<typeof given>[0], string][] = [
      [{ offerings: { isLoading: true } }, 'Memuat...'],
      [{ offerings: { isError: true } }, 'Gagal memuat kelas kuliah.'],
      [{ offerings: [] }, 'Belum ada kelas kuliah di 2026/2027 Ganjil.'],
      [{ terms: [] }, 'Belum ada semester.'],
      [{ terms: { isError: true } }, 'Gagal memuat semester.'],
      // A failed refetch keeps the classes it had
      [{ offerings: { data: [offering('o1')], isError: true } }, 'Batalkan kelas kuliah ini…'],
    ]
    for (const [g, last] of states) {
      given(g)
      render()
      expect(text(panel('mata-kuliah')!).endsWith(last)).toBe(true)
    }
  })

  it('lists each class with its programs, students, dosen and jadwal, and what can be done to it', async () => {
    given({
      plan: row({ generated: true }),
      offerings: [
        offering('o1', { leftCount: 2 }),
        offering('o2', { cancelled: true, lecturers: [], slots: [] }),
        offering('o3', { termClosed: true }),
      ],
      packages: [{ level: 'd3', semester: 3, courses: [{ id: 'c-o1' }] }, { level: 'd1', semester: 3, courses: [{ id: 'c-o1' }] }],
    })
    render()
    const rows = [...panel('mata-kuliah')!.matchAll(/<li class="([^"]*)">([\s\S]*?)<\/ul><\/div><\/li>/g)]
    expect(rows.map((r) => r[1])).toEqual([
      'flex flex-wrap items-start justify-between gap-2 p-3 text-sm ',
      'flex flex-wrap items-start justify-between gap-2 p-3 text-sm opacity-60',
      'flex flex-wrap items-start justify-between gap-2 p-3 text-sm ',
    ])
    expect(rows.map((r) => text(r[2]!.slice(0, r[2]!.indexOf('<div data-menu'))))).toEqual([
      'MKo1 Mata kuliah o1 untuk D1, D3 · 3 SKS · 20 mahasiswa · 2 berhenti ikut Bu Ani Senin 08.00–09.40, R1',
      'MKo2 Mata kuliah o2 3 SKS · 20 mahasiswa · dibatalkan Belum ada dosen Belum ada jadwal',
      'MKo3 Mata kuliah o3 3 SKS · 20 mahasiswa Bu Ani Senin 08.00–09.40, R1',
    ])
    expect(rows.map((r) => links(r[2]!))).toEqual([
      [
        '/manajemen/jadwal/$id {"id":"o1"}: MKo1 Mata kuliah o1',
        '/manajemen/jadwal/$id {"id":"o1"} #dosen: Ganti dosen',
        '/manajemen/jadwal/$id {"id":"o1"} #jadwal: Ubah jadwal',
        '/manajemen/jadwal/$id {"id":"o1"} #mahasiswa: Lihat mahasiswa',
        '/manajemen/jadwal/$id {"id":"o1"} #mahasiswa: Tambah mahasiswa dari kelas lain',
        '/manajemen/jadwal/$id {"id":"o1"}: Batalkan kelas kuliah ini…',
      ],
      ['/manajemen/jadwal/$id {"id":"o2"}: MKo2 Mata kuliah o2', '/manajemen/jadwal/$id {"id":"o2"} #mahasiswa: Lihat mahasiswa'],
      ['/manajemen/jadwal/$id {"id":"o3"}: MKo3 Mata kuliah o3', '/manajemen/jadwal/$id {"id":"o3"} #mahasiswa: Lihat mahasiswa'],
    ])
    expect(rows.map((r) => (r[2]!.match(/<hr\/>/g) ?? []).length)).toEqual([1, 1, 0])
    expect(rows[0]![2]).toContain('<li data-item="destructive">')
    expect(h.buttons.filter((b) => b.label === 'Ubah ').length).toBe(3)
    expect(html).toContain('aria-label="Ubah Mata kuliah o1"')

    expect(h.items).toEqual([{ label: 'Pulihkan', onSelect: expect.any(Function), disabled: false }])
    h.items[0]!.onSelect!()
    const restore = await mutation('POST', '/api/class-offerings/{id}/restore', 'o2')
    expect(restore.mutate).toHaveBeenCalledWith('o2')
    expect(restore.request[1]).toEqual({ params: { path: { id: 'o2' } } })
    restore.options.onSuccess!({ droppedLecturers: ['Pak Budi'] } as never)
    expect(h.toast.success).toHaveBeenCalledWith('Kelas kuliah dipulihkan. Pak Budi dilepas karena sudah tidak aktif; pilih dosen lain.')
    expect(h.invalidate.mock.calls).toEqual([[{ queryKey: ['class-offerings'] }], [{ queryKey: ['cohorts'] }]])
    restore.options.onError!(new Error('Tidak bisa') as never)
    expect(h.toast.error).toHaveBeenCalledWith('Tidak bisa')
  })

  it('names the programs only for a kelas of several, once the kurikulum is in', () => {
    const packages = [{ level: 'd3', semester: 3, courses: [{ id: 'c-o1' }] }]
    given({ plan: row({ generated: true }), offerings: [offering('o1')], packages, cohorts: [cohort({ programs: ['d3'] })] })
    render()
    expect(text(panel('mata-kuliah')!)).not.toContain('untuk')
    given({ plan: row({ generated: true }), offerings: [offering('o1')], packages: [] })
    render()
    expect(text(panel('mata-kuliah')!)).not.toContain('untuk')
  })
})

describe('Mahasiswa tab', () => {
  it('shows each state of the list, with the link to the Mahasiswa page and Tambah mahasiswa', () => {
    const states: [Student[] | QueryState, string][] = [
      [{ isLoading: true }, 'Memuat...'],
      [{ isError: true }, 'Gagal memuat mahasiswa.'],
      [[], 'Belum ada mahasiswa.'],
    ]
    for (const [students, last] of states) {
      given({ students })
      render()
      expect(text(panel('mahasiswa')!)).toBe(`Mahasiswa otomatis ikut kelas kuliah di kelasnya, tidak perlu dimasukkan satu per satu. Buka di halaman Mahasiswa Tambah mahasiswa ${last}`)
    }
    expect(links(panel('mahasiswa')!)).toEqual(['/manajemen/mahasiswa {"kelas":["k1"]}: Buka di halaman Mahasiswa'])
    expect(button('Tambah mahasiswa').disabled).toBe(false)
    // A failed refetch keeps the list it had
    given({ students: { data: { items: [student('s1', 'Ayu', '001', 'd1', 'in_house')], total: 1 }, isError: true } })
    render()
    expect(text(panel('mahasiswa')!)).toContain('Ayu 001')
    expect(html).not.toContain('data-stub="add-to-kelas"')
  })

  it('lists the students as the API sends them, each with Keluarkan', () => {
    given({ students: [student('s1', 'Wayan', '002', 'd3', 'training'), student('s2', 'Ayu', '001', 'd1', 'in_house')] })
    render()
    const table = panel('mahasiswa')!.slice(panel('mahasiswa')!.indexOf('<table'))
    // Unsorted until a header is clicked
    expect(table).not.toContain('aria-sort')
    expect([...table.matchAll(/<button type="button" class="inline-flex items-center gap-1 font-medium">([^<]*)<\/button>/g)].map((m) => m[1])).toEqual(['Nama', 'NIM', 'Program', 'Status'])
    expect(text(table)).toBe('Nama NIM Program Status Aksi Wayan 002 D3 Magang Keluarkan Ayu 001 D1 In house Keluarkan')
    expect(table).toContain('aria-label="Keluarkan Wayan (002) dari kelas"')
    expect(table).toContain('class="rounded-full px-2 py-0.5 text-xs bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200"')
    expect(h.buttons.filter((b) => b.label === 'Keluarkan').length).toBe(2)
    expect(html).not.toContain('data-confirm')
  })

  it('takes a student out of the kelas with PATCH cohortId null', async () => {
    given({ students: [student('s1', 'Wayan', '002', 'd3', 'training')] })
    render()
    const remove = await mutation('PATCH', '/api/students/{id}', { id: 's1', name: 'Wayan' })
    expect(remove.request[1]).toEqual({ params: { path: { id: 's1' } }, body: { cohortId: null, fromCohortId: 'k1' } })
    await remove.options.onSuccess!(undefined as never, { id: 's1', name: 'Wayan' } as never)
    expect(h.toast.success).toHaveBeenCalledWith('Wayan keluar dari kelas HK 2025 A')
    expect(h.invalidate).toHaveBeenCalledWith({ queryKey: ['cohorts'] })
    remove.options.onError!(new Error('Ditolak') as never)
    expect(h.toast.error).toHaveBeenCalledWith('Ditolak')
  })
})

describe('Jadwal mingguan tab', () => {
  it('shows the week of the live classes, or says there are none', () => {
    given({ offerings: [offering('o1'), offering('o2', { cancelled: true })] })
    render()
    expect(panel('jadwal')).toBe('<div data-stub="timetable" data-offerings="o1" data-entries="1"></div>')
    given({ offerings: [offering('o2', { cancelled: true })] })
    render()
    expect(text(panel('jadwal')!)).toBe('Belum ada kelas kuliah untuk dijadwalkan.')
  })
})

describe('requests', () => {
  it('asks for the kelas, terms, plan, classes, kurikulum and students with these keys', async () => {
    given({})
    render()
    expect(h.queryCalls.map((c) => `${c.key}${c.enabled ? '' : ' (off)'}`)).toEqual([
      '["cohorts","kelas-page"]',
      '["terms","all"]',
      '["class-offerings","plan","t1"]',
      '["class-offerings","t1","kelas","k1"]',
      '["curriculum-packages","jurusan","j1"]',
      '["students","kelas","k1"]',
    ])
    h.api.GET.mockResolvedValue({ data: { items: [] }, response: { ok: true } })
    for (const c of h.queryCalls) await c.queryFn()
    expect(h.api.GET.mock.calls).toEqual([
      ['/api/cohorts', { params: { query: { page: 1, pageSize: 100 } } }],
      ['/api/terms', { params: { query: { pageSize: 100 } } }],
      ['/api/class-offerings/plan', { params: { query: { termId: 't1' } } }],
      ['/api/class-offerings', { params: { query: { termId: 't1', cohortId: 'k1', page: 1, pageSize: 100 } } }],
      ['/api/curriculum-packages', { params: { query: { jurusanId: 'j1', pageSize: 100 } } }],
      ['/api/students', { params: { query: { kelas: ['k1'], pageSize: 100 } } }],
    ])
  })

  it('waits for a term before the plan and classes, and for the kelas before its kurikulum', () => {
    given({ terms: [], cohorts: [] })
    render()
    expect(h.queryCalls.map((c) => `${c.key}${c.enabled ? '' : ' (off)'}`)).toEqual([
      '["cohorts","kelas-page"]',
      '["terms","all"]',
      '["class-offerings","plan",null] (off)',
      '["class-offerings",null,"kelas","k1"] (off)',
      '["curriculum-packages","jurusan",null] (off)',
      '["students","kelas","k1"]',
    ])
  })
})
