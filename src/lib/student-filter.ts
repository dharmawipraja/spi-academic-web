import { z } from 'zod'
import type { paths } from '@/lib/api/schema'
import { ALUMNI_STATUS_LABELS, ALUMNI_STATUSES, GENDER_LABELS, LEVEL_LABELS, LEVELS, PAYMENT_LABELS, STUDENT_STATUS_LABELS, STUDENT_STATUSES, WISUDA_STATUS_LABELS, WISUDA_STATUSES } from '@/lib/labels'
import { type Facet, type FacetKeys, facetParam, listSearchShape, sortParam } from '@/lib/list-search'

type SortKey = NonNullable<NonNullable<paths['/api/students']['get']['parameters']['query']>['sort']>
export const STUDENT_SORTS = ['nim', 'name', 'gender', 'intakeYear', 'angkatan', 'level', 'jurusan', 'status', 'ojtPartner', 'supervisor', 'balance', 'balanceUpdatedAt', 'magangStartedOn', 'magangEndedOn'] as const satisfies readonly SortKey[]

// The Mahasiswa list URL: ?q=ayu&status=["training"]&sort=name&page=2. Filter keys match the API's.
export const studentSearch = z.object({
  ...listSearchShape,
  sort: sortParam(STUDENT_SORTS),
  intakeYear: facetParam(z.string().regex(/^\d{4}$/)),
  level: facetParam(z.enum(LEVELS)),
  jurusan: facetParam(z.string().max(20)),
  status: facetParam(z.enum(STUDENT_STATUSES)),
  wisuda: facetParam(z.enum(WISUDA_STATUSES)),
  alumni: facetParam(z.enum(ALUMNI_STATUSES)),
  payment: facetParam(z.enum(['lunas', 'belum', 'belum_diisi'])),
  gender: facetParam(z.enum(['l', 'p'])),
  origin: facetParam(z.enum(['baru', 'lanjut'])),
  // A dosen id, or 'none' for students without a pembimbing
  supervisor: facetParam(z.union([z.uuid(), z.literal('none')])),
})
export type StudentSearch = z.infer<typeof studentSearch>
export type StudentFacetKey = FacetKeys<StudentSearch>

const lookup = (map: Record<string, string>) => (v: string) => map[v] ?? v

// Facet order is the order of the filter buttons and chips.
export const FACETS: Facet<StudentFacetKey>[] = [
  { key: 'status', label: 'Status perkuliahan', name: lookup(STUDENT_STATUS_LABELS) },
  { key: 'jurusan', label: 'Jurusan', name: (v) => v },
  { key: 'level', label: 'Program', name: lookup(LEVEL_LABELS) },
  { key: 'intakeYear', label: 'Tahun masuk', name: (v) => v },
  { key: 'origin', label: 'Asal', name: lookup({ baru: 'Baru', lanjut: 'Lanjut program' }) },
  { key: 'wisuda', label: 'Status wisuda', name: lookup(WISUDA_STATUS_LABELS) },
  { key: 'alumni', label: 'Status alumni', name: lookup(ALUMNI_STATUS_LABELS) },
  { key: 'payment', label: 'Pembayaran', name: lookup(PAYMENT_LABELS) },
  { key: 'gender', label: 'Gender', name: lookup(GENDER_LABELS) },
  // Values are dosen ids; the API sends each one's name as the facet label, this is only the fallback.
  { key: 'supervisor', label: 'Dosen pembimbing', name: () => 'Dosen' },
]

// The first four sit in view; the rest open under "Filter lain"
export const MORE_FACETS: readonly StudentFacetKey[] = ['origin', 'wisuda', 'alumni', 'payment', 'gender', 'supervisor']

type NotLulusInput =
  | { statuses: readonly string[] }
  | { total: number; statusFilter?: readonly string[]; statusCounts: readonly { value: string; count: number }[] }

/** How many of the rows are not Lulus, so a bulk alumni action can say how many it skips. */
export function notLulus(p: NotLulusInput): number {
  if ('statuses' in p) return p.statuses.filter((s) => s !== 'lulus').length
  // The status counts ignore the status filter, so a filter without 'lulus' leaves no Lulus rows in the result
  const lulus = !p.statusFilter?.length || p.statusFilter.includes('lulus') ? (p.statusCounts.find((c) => c.value === 'lulus')?.count ?? 0) : 0
  return p.total - lulus
}

// The Magang page shows one of three lists (?list=belum; none means sedang), so it has no status, payment or gender filter
export const magangSearch = studentSearch
  .pick({ q: true, page: true, dir: true, sort: true, intakeYear: true, level: true, jurusan: true, supervisor: true })
  .extend({ list: z.enum(['belum', 'sedang', 'menunggu_laporan']).optional().catch(undefined) })
export type MagangSearch = z.infer<typeof magangSearch>
type MagangFacetKey = FacetKeys<MagangSearch>
const MAGANG_KEYS: readonly string[] = ['intakeYear', 'level', 'jurusan', 'supervisor'] satisfies MagangFacetKey[]
// Built in MAGANG_KEYS order, not FACETS order, so the Magang filters keep their place
export const MAGANG_FACETS = MAGANG_KEYS.map((k) => FACETS.find((f) => f.key === k)! as Facet<MagangFacetKey>)
