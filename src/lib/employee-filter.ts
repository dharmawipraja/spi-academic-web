import { z } from 'zod'
import type { paths } from '@/lib/api/schema'
import { type Facet, type FacetKeys, facetParam, listSearchShape, sortParam } from '@/lib/list-search'
import { EMPLOYEE_ROLES, ROLE_LABELS, type Role } from '@/lib/roles'

type SortKey = NonNullable<NonNullable<paths['/api/employees']['get']['parameters']['query']>['sort']>
export const EMPLOYEE_SORTS = ['name', 'employeeNumber', 'position', 'email', 'status'] as const satisfies readonly SortKey[]

// The Database Pegawai URL. Filter keys match the API's.
export const employeeSearch = z.object({
  ...listSearchShape,
  sort: sortParam(EMPLOYEE_SORTS),
  role: facetParam(z.enum(EMPLOYEE_ROLES)),
  status: facetParam(z.enum(['aktif', 'nonaktif'])),
})
export type EmployeeSearch = z.infer<typeof employeeSearch>

// Facet order is the order of the filter buttons and chips.
export const EMPLOYEE_FACETS: Facet<FacetKeys<EmployeeSearch>>[] = [
  { key: 'role', label: 'Peran', name: (v) => ROLE_LABELS[v as Role] ?? v },
  { key: 'status', label: 'Status', name: (v) => (v === 'aktif' ? 'Aktif' : 'Nonaktif') },
]
