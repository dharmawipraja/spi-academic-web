import type { Role } from '@/lib/roles'

export type PortalKey = 'manajemen' | 'dosen' | 'mahasiswa' | 'pendaftaran'

export const PORTALS: Record<PortalKey, { label: string; path: string; roles: Role[] }> = {
  manajemen: {
    label: 'Portal Manajemen',
    path: '/manajemen',
    roles: ['admin_sistem', 'staf_akademik', 'staf_keuangan', 'pimpinan'],
  },
  dosen: { label: 'Portal Dosen', path: '/dosen', roles: ['dosen'] },
  mahasiswa: { label: 'Portal Mahasiswa', path: '/mahasiswa', roles: ['mahasiswa'] },
  pendaftaran: { label: 'Pendaftaran', path: '/pendaftaran', roles: ['calon_mahasiswa'] },
}

// Object key order is the portal order.
const PORTAL_KEYS = Object.keys(PORTALS) as PortalKey[]

export function portalsForRoles(roles: Role[]): PortalKey[] {
  return PORTAL_KEYS.filter((k) => PORTALS[k].roles.some((r) => roles.includes(r)))
}

export function homePathForRoles(roles: Role[]): string {
  const first = portalsForRoles(roles)[0]
  return first ? PORTALS[first].path : '/tidak-ada-akses'
}

export type NavItem = { label: string; to: string; roles?: Role[] }

export function navItems(portal: PortalKey, roles: Role[]): NavItem[] {
  const base = PORTALS[portal].path
  const items: NavItem[] = [{ label: 'Dashboard', to: base }]
  if (portal === 'manajemen') {
    const staf: Role[] = ['staf_akademik']
    items.push(
      { label: 'Mahasiswa', to: `${base}/mahasiswa`, roles: staf },
      { label: 'Kelas', to: `${base}/kelas`, roles: staf },
      { label: 'Kelas Kuliah', to: `${base}/kelas-kuliah`, roles: staf },
      { label: 'Mata Kuliah', to: `${base}/mata-kuliah`, roles: staf },
      { label: 'Kurikulum', to: `${base}/kurikulum`, roles: staf },
      { label: 'Semester', to: `${base}/semester`, roles: staf },
      { label: 'Jurusan', to: `${base}/jurusan`, roles: staf },
      { label: 'Pegawai', to: `${base}/pegawai`, roles: ['admin_sistem'] },
      { label: 'Pengguna', to: `${base}/pengguna`, roles: ['admin_sistem'] },
      { label: 'Log Audit', to: `${base}/audit`, roles: ['admin_sistem'] },
    )
  }
  if (portal === 'dosen') items.push({ label: 'Jadwal', to: `${base}/jadwal` }, { label: 'Kelas Saya', to: `${base}/kelas` })
  if (portal === 'mahasiswa') items.push({ label: 'KRS', to: `${base}/krs` }, { label: 'Jadwal', to: `${base}/jadwal` })
  return items.filter((i) => !i.roles || i.roles.some((r) => roles.includes(r)))
}
