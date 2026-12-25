import { z } from 'zod'
import type { paths } from '@/lib/api/schema'
import { MAGANG_STATES, NILAI_STATES, NILAI_STATE_LABELS, ALUMNI_STATUS_LABELS, ALUMNI_STATUSES, GENDER_LABELS, INTAKE_WAVE_LABELS, LOGIN_STATE_LABELS, LOGIN_STATES, INTAKE_WAVES, LEVEL_LABELS, LEVELS, PAYMENT_LABELS, STUDENT_STATUS_LABELS, STUDENT_STATUSES, WISUDA_WORD_LABELS, WISUDA_WORDS } from '@/lib/labels'
import { type Facet, type FacetKeys, facetParam, listSearchShape, sortParam } from '@/lib/list-search'

type SortKey = NonNullable<NonNullable<paths['/api/students']['get']['parameters']['query']>['sort']>
export const STUDENT_SORTS = ['nim', 'name', 'gender', 'intakeYear', 'intakeWave', 'angkatan', 'level', 'jurusan', 'status', 'ojtPartner', 'supervisor', 'balance', 'balanceUpdatedAt', 'magangStartedOn', 'magangEndedOn'] as const satisfies readonly SortKey[]

// The Mahasiswa list URL: ?q=ayu&status=["training"]&sort=name&page=2. Filter keys match the API's.
export const studentSearch = z.object({
  ...listSearchShape,
  sort: sortParam(STUDENT_SORTS),
  intakeYear: facetParam(z.string().regex(/^\d{4}$/)),
  intakeWave: facetParam(z.enum(INTAKE_WAVES)),
  level: facetParam(z.enum(LEVELS)),
  jurusan: facetParam(z.string().max(20)),
  status: facetParam(z.enum(STUDENT_STATUSES)),
  wisuda: facetParam(z.enum(WISUDA_WORDS)),
  alumni: facetParam(z.enum(ALUMNI_STATUSES)),
  payment: facetParam(z.enum(['lunas', 'belum', 'belum_diisi'])),
  gender: facetParam(z.enum(['l', 'p'])),
  origin: facetParam(z.enum(['baru', 'lanjut'])),
  login: facetParam(z.enum(LOGIN_STATES)),
  // A dosen id, or 'none' for students without a pembimbing
  supervisor: facetParam(z.union([z.uuid(), z.literal('none')])),
  // The open kelas's id; the Kelas page links here with one
  // or 'none' for no kelas (Tanpa kelas)
  kelas: facetParam(z.union([z.uuid(), z.literal('none')])),
})
export type StudentSearch = z.infer<typeof studentSearch>

type Payment = NonNullable<StudentSearch['payment']>[number]
/** The payment tab that shows the Pembayaran filter: Semua with none picked, the one picked, or none of them when two or more are (SAK-62) */
export function paymentTab(payment: readonly Payment[] | undefined): 'semua' | Payment | null {
  const [only, ...more] = payment ?? []
  return only === undefined ? 'semua' : more.length === 0 ? only : null
}
type StudentFacetKey = FacetKeys<StudentSearch>

const lookup = (map: Record<string, string>) => (v: string) => map[v] ?? v

// Facet order is the order of the filter buttons and chips.
export const FACETS: Facet<StudentFacetKey>[] = [
  { key: 'status', label: 'Status perkuliahan', name: lookup(STUDENT_STATUS_LABELS) },
  { key: 'jurusan', label: 'Jurusan', name: (v) => v },
  { key: 'level', label: 'Program', name: lookup(LEVEL_LABELS) },
  { key: 'intakeYear', label: 'Tahun masuk', name: (v) => v },
  { key: 'intakeWave', label: 'Gelombang masuk', name: lookup(INTAKE_WAVE_LABELS) },
  { key: 'origin', label: 'Asal', name: lookup({ baru: 'Baru', lanjut: 'Lanjut program' }) },
  { key: 'login', label: 'Akun login', name: lookup(LOGIN_STATE_LABELS) },
  { key: 'wisuda', label: 'Status wisuda', name: lookup(WISUDA_WORD_LABELS) },
  { key: 'alumni', label: 'Status alumni', name: lookup(ALUMNI_STATUS_LABELS) },
  { key: 'payment', label: 'Pembayaran', name: lookup(PAYMENT_LABELS) },
  { key: 'gender', label: 'Gender', name: lookup(GENDER_LABELS) },
  // Values are dosen ids; the API sends each one's name as the facet label, this is only the fallback.
  { key: 'supervisor', label: 'Dosen pembimbing', name: () => 'Dosen' },
  // Values are kelas ids; the API sends each one's name as the facet label
  { key: 'kelas', label: 'Kelas', name: () => 'Kelas' },
]

// The first four sit in view; the rest open under "Filter lain"
export const MORE_FACETS: readonly StudentFacetKey[] = ['intakeWave', 'origin', 'login', 'wisuda', 'alumni', 'payment', 'gender', 'supervisor', 'kelas']

type NotLulusInput =
  | { statuses: readonly (string | undefined)[] }
  | { total: number; statusFilter?: readonly string[]; statusCounts: readonly { value: string; count: number }[] }

/**
 * How many of the rows are not Lulus, so a bulk alumni action can say how many it skips. A ticked row whose status the page
 * never saw (undefined) isn't counted: the result names whoever was skipped.
 */
export function notLulus(p: NotLulusInput): number {
  if ('statuses' in p) return p.statuses.filter((s) => s !== undefined && s !== 'lulus').length
  // The status counts ignore the status filter, so a filter without 'lulus' leaves no Lulus rows in the result
  const lulus = !p.statusFilter?.length || p.statusFilter.includes('lulus') ? (p.statusCounts.find((c) => c.value === 'lulus')?.count ?? 0) : 0
  return p.total - lulus
}

// The Magang page shows one of four lists (?list=belum; none means sedang), so it has no status, payment or gender filter.
// Partner and kelas are ids (the API sends each one's name with its counts), angkatan a digit string.
export const magangSearch = studentSearch
  .pick({ q: true, page: true, dir: true, sort: true, level: true, jurusan: true, supervisor: true })
  .extend({
    list: z.enum(MAGANG_STATES).optional().catch(undefined),
    angkatan: facetParam(z.string().regex(/^\d{1,3}$/)),
    // or 'none' for no kelas (Tanpa kelas)
  kelas: facetParam(z.union([z.uuid(), z.literal('none')])),
    partner: facetParam(z.uuid()),
    // The two nilai of a student back from magang (Menunggu laporan and Laporan diterima only)
    nilai: facetParam(z.enum(NILAI_STATES)),
    // "Lebih dari 6 bulan": a running magang begun over six months ago, or with no known Mulai
    lama6: z.literal(true).optional().catch(undefined),
  })
type MagangSearch = z.infer<typeof magangSearch>
type MagangFacetKey = FacetKeys<MagangSearch>
// The order of the filter buttons: Jurusan, Angkatan, Kelas, Tempat magang, Dosen pembimbing; the page shows Dosen pembimbing on Sedang magang only
const MAGANG_FACET_DEFS: Facet<MagangFacetKey>[] = [
  { key: 'jurusan', label: 'Jurusan', name: (v) => v },
  { key: 'level', label: 'Program', name: lookup(LEVEL_LABELS) },
  { key: 'angkatan', label: 'Angkatan', name: (v) => v },
  { key: 'kelas', label: 'Kelas', name: () => 'Kelas' },
  { key: 'partner', label: 'Tempat magang', name: () => 'Tempat magang' },
  { key: 'supervisor', label: 'Dosen pembimbing', name: () => 'Dosen' },
  { key: 'nilai', label: 'Nilai', name: lookup(NILAI_STATE_LABELS) },
]
export const MAGANG_FACETS = MAGANG_FACET_DEFS
