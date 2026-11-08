import { z } from 'zod'
import type { paths } from '@/lib/api/schema'
import { GENDER_LABELS, LEVEL_LABELS, LEVELS, PAYMENT_LABELS, STUDENT_STATUS_LABELS, STUDENT_STATUSES } from '@/lib/labels'
import { type Facet, type FacetKeys, facetParam, listSearchShape, sortParam } from '@/lib/list-search'

type SortKey = NonNullable<NonNullable<paths['/api/students']['get']['parameters']['query']>['sort']>
export const STUDENT_SORTS = ['nim', 'name', 'gender', 'angkatan', 'level', 'jurusan', 'status', 'ojtPlace', 'supervisor', 'balance', 'balanceUpdatedAt'] as const satisfies readonly SortKey[]

// The Database Mahasiswa URL: ?q=ayu&status=["training"]&sort=name&page=2. Filter keys match the API's.
export const studentSearch = z.object({
  ...listSearchShape,
  sort: sortParam(STUDENT_SORTS),
  angkatan: facetParam(z.string().regex(/^\d{4}-(ganjil|genap)$/)),
  level: facetParam(z.enum(LEVELS)),
  jurusan: facetParam(z.string().max(20)),
  status: facetParam(z.enum(STUDENT_STATUSES)),
  payment: facetParam(z.enum(['lunas', 'belum', 'belum_diisi'])),
  gender: facetParam(z.enum(['l', 'p'])),
  // A dosen id, or 'none' for students without a pembimbing
  supervisor: facetParam(z.union([z.uuid(), z.literal('none')])),
})
export type StudentSearch = z.infer<typeof studentSearch>
export type StudentFacetKey = FacetKeys<StudentSearch>

const lookup = (map: Record<string, string>) => (v: string) => map[v] ?? v

// Facet order is the order of the filter buttons and chips.
export const FACETS: Facet<StudentFacetKey>[] = [
  {
    key: 'angkatan',
    label: 'Angkatan',
    name: (v) => {
      const [year, term] = v.split('-')
      return `${year} ${term === 'ganjil' ? 'Ganjil' : 'Genap'}`
    },
  },
  { key: 'level', label: 'Program', name: lookup(LEVEL_LABELS) },
  { key: 'jurusan', label: 'Jurusan', name: (v) => v },
  { key: 'status', label: 'Status pendidikan', name: lookup(STUDENT_STATUS_LABELS) },
  { key: 'payment', label: 'Pembayaran', name: lookup(PAYMENT_LABELS) },
  { key: 'gender', label: 'Gender', name: lookup(GENDER_LABELS) },
  // Values are dosen ids; the API sends each one's name as the facet label, this is only the fallback.
  { key: 'supervisor', label: 'Dosen pembimbing', name: () => 'Dosen' },
]

// The Magang page lists Training students, or In house ones (?view=in_house) to start their magang, so it has no status, payment or gender filter
export const magangSearch = studentSearch
  .pick({ q: true, page: true, dir: true, sort: true, angkatan: true, level: true, jurusan: true, supervisor: true })
  .extend({ view: z.literal('in_house').optional().catch(undefined) })
export type MagangSearch = z.infer<typeof magangSearch>
type MagangFacetKey = FacetKeys<MagangSearch>
const MAGANG_KEYS: readonly string[] = ['angkatan', 'level', 'jurusan', 'supervisor'] satisfies MagangFacetKey[]
export const MAGANG_FACETS = FACETS.filter((f): f is Facet<MagangFacetKey> => MAGANG_KEYS.includes(f.key))
