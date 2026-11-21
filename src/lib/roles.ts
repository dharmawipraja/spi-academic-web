import type { components } from '@/lib/api/schema'

export type Me = components['schemas']['Me']
export type Role = Me['roles'][number]

export const ROLE_LABELS: Record<Role, string> = {
  admin_sistem: 'Admin Sistem',
  staf_akademik: 'Staf Akademik',
  pimpinan: 'Pimpinan',
  dosen: 'Dosen',
  mahasiswa: 'Mahasiswa',
  calon_mahasiswa: 'Calon Mahasiswa',
}

export const EMPLOYEE_ROLES = ['admin_sistem', 'staf_akademik', 'pimpinan', 'dosen'] as const satisfies readonly Role[]

// Staf Akademik without Admin Sistem sees only dosen on the employee page (the API narrows the list the same way)
export const employeesLabel = (roles: readonly Role[]): 'Pegawai' | 'Dosen' => (roles.includes('staf_akademik') && !roles.includes('admin_sistem') ? 'Dosen' : 'Pegawai')
