import type { components } from '@/lib/api/schema'
import { GENDER_LABELS, LEVEL_LABELS, PAYMENT_LABELS, STUDENT_STATUS_LABELS, type Level, type StudentStatus } from '@/lib/labels'

export type StudentFilterState = {
  search: string
  angkatan: string[]
  level: Level[]
  jurusan: string[]
  status: StudentStatus[]
  payment: ('lunas' | 'belum')[]
  gender: ('l' | 'p')[]
  supervisor: string[]
}
export type FacetKey = Exclude<keyof StudentFilterState, 'search'>

export const emptyFilter: StudentFilterState = { search: '', angkatan: [], level: [], jurusan: [], status: [], payment: [], gender: [], supervisor: [] }

const lookup = (map: Record<string, string>) => (v: string) => map[v] ?? v

// Facet order is the order of chips and of the filter panel.
export const FACETS: { key: FacetKey; label: string; name: (value: string) => string }[] = [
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

// The key decides the element type, so the casts only bridge the string value.
const list = (f: StudentFilterState, key: FacetKey) => f[key] as string[]

export const toggleValue = (f: StudentFilterState, key: FacetKey, value: string): StudentFilterState => ({
  ...f,
  [key]: list(f, key).includes(value) ? list(f, key).filter((v) => v !== value) : [...list(f, key), value],
})

export const removeValue = (f: StudentFilterState, key: FacetKey, value: string): StudentFilterState => ({
  ...f,
  [key]: list(f, key).filter((v) => v !== value),
})

export const clearFilters = (f: StudentFilterState): StudentFilterState => ({ ...emptyFilter, search: f.search })

export const activeChips = (f: StudentFilterState): { key: FacetKey; value: string }[] =>
  FACETS.flatMap(({ key }) => list(f, key).map((value) => ({ key, value })))

export function toQuery(f: StudentFilterState): components['schemas']['StudentFilter'] {
  const q: components['schemas']['StudentFilter'] = {}
  const search = f.search.trim()
  if (search) q.search = search
  for (const { key } of FACETS) if (f[key].length) (q as Record<string, unknown>)[key] = f[key]
  return q
}
