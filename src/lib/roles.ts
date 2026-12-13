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
export type EmployeeRole = (typeof EMPLOYEE_ROLES)[number]

// Staf Akademik without Admin Sistem sees only dosen on the employee page (the API narrows the list the same way)
export const employeesLabel = (roles: readonly Role[]): 'Pegawai' | 'Dosen' => (roles.includes('staf_akademik') && !roles.includes('admin_sistem') ? 'Dosen' : 'Pegawai')

// A student with no pegawai role: their password only goes to their own email (Aktifkan akun login), so Pengguna can't reset it (SAK-22)
export const isStudentOnly = (roles: readonly Role[]): boolean =>
  roles.includes('mahasiswa') && !roles.some((r) => (EMPLOYEE_ROLES as readonly Role[]).includes(r))

/**
 * The roles Atur Peran offers: the pegawai ones, and a student role only where the account has it already, since a student
 * account is made on the Mahasiswa page with its student data (the API refuses a new one, STUDENT_ROLE_ELSEWHERE; SAK-86).
 */
export const roleOptions = (current: readonly Role[]): Role[] =>
  (Object.keys(ROLE_LABELS) as Role[]).filter((r) => (EMPLOYEE_ROLES as readonly Role[]).includes(r) || current.includes(r))

/**
 * Whether Nonaktifkan is greyed for this viewer: it ends the whole login, so Staf Akademik switches only an account whose
 * one role, of all it holds (a mahasiswa role counted), is Dosen, as the API (STATUS_ADMIN_ONLY; SAK-85).
 */
export const statusLocked = (account: { dosenOnly: boolean }, isAdmin: boolean): boolean => !isAdmin && !account.dosenOnly
