import type { components } from '@/lib/api/schema'

export type Me = components['schemas']['Me']
export type Role = Me['roles'][number]

export const ROLE_LABELS: Record<Role, string> = {
  admin_sistem: 'Admin Sistem',
  staf_akademik: 'Staf Akademik',
  staf_keuangan: 'Staf Keuangan',
  pimpinan: 'Pimpinan',
  dosen: 'Dosen',
  mahasiswa: 'Mahasiswa',
  calon_mahasiswa: 'Calon Mahasiswa',
}

export const EMPLOYEE_ROLES = ['admin_sistem', 'staf_akademik', 'staf_keuangan', 'pimpinan', 'dosen'] as const satisfies readonly Role[]
