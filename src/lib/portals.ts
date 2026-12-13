import { type Role, employeesLabel } from '@/lib/roles'

export type PortalKey = 'manajemen' | 'dosen' | 'mahasiswa' | 'pendaftaran'

export const PORTALS: Record<PortalKey, { label: string; path: string; roles: Role[] }> = {
  manajemen: {
    label: 'Portal Manajemen',
    path: '/manajemen',
    roles: ['admin_sistem', 'staf_akademik', 'pimpinan'],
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

export type NavGroup = 'Setiap semester' | 'Data dasar' | 'Kemahasiswaan' | 'Kemitraan' | 'Pengaturan'
export type NavItem = { label: string; to: string; roles?: Role[]; group?: NavGroup }

// Keeps item order; groups appear in the order of their first item.
export function navGroups(items: NavItem[]): { group: string | null; items: NavItem[] }[] {
  const out: { group: string | null; items: NavItem[] }[] = []
  for (const item of items) {
    const group = item.group ?? null
    const found = out.find((g) => g.group === group)
    if (found) found.items.push(item)
    else out.push({ group, items: [item] })
  }
  return out
}

// Pimpinan reads Mahasiswa, Kelas kuliah, Magang and Mitra; only Staf Akademik changes them (the API refuses everyone else too)
// A portal's root (its Dashboard) is active only on itself; any other item also on the pages under it
export const isNavActive = (to: string, pathname: string, portalPath: string): boolean =>
  to === portalPath ? pathname === to : pathname === to || pathname.startsWith(to + '/')

export const canChangeData = (roles: Role[]): boolean => roles.includes('staf_akademik')

export function navItems(portal: PortalKey, roles: Role[]): NavItem[] {
  const base = PORTALS[portal].path
  const items: NavItem[] = [{ label: portal === 'manajemen' ? 'Beranda' : 'Dashboard', to: base }]
  if (portal === 'manajemen') {
    const staf: Role[] = ['staf_akademik']
    const item = (group: NavGroup, roles: Role[]) => (label: string, path: string): NavItem => ({ label, to: `${base}/${path}`, roles, group })
    // Setiap semester: what staff do each term, in that order. Data dasar: set up once, then rarely touched.
    const semester = item('Setiap semester', staf)
    const dasar = item('Data dasar', staf)
    // Kemahasiswaan: the student's path outside class, in the order it happens (later Pengajuan, Alumni)
    const km = item('Kemahasiswaan', staf)
    // Pengaturan dokumen too: only Admin Sistem, for now (owner, 2026-12-08)
    const admin = item('Pengaturan', ['admin_sistem'])
    // Pimpinan reads these too (owner, 2026-11-30): ungrouped for them, since the group names describe staff work
    const read = (group: NavGroup) => (label: string, path: string): NavItem => ({ label, to: `${base}/${path}`, roles: ['staf_akademik', 'pimpinan'], group: roles.includes('staf_akademik') ? group : undefined })
    items.push(
      // Admin Sistem too, for Buka lagi of a semester closed too early (owner, 2026-12-09); the page shows them only that
      { ...semester('Semester', 'semester'), roles: ['staf_akademik', 'admin_sistem'] },
      semester('Kelas', 'kelas'),
      read('Setiap semester')('Mahasiswa', 'mahasiswa'),
      read('Setiap semester')('Kelas kuliah & jadwal', 'jadwal'),
      dasar('Kurikulum', 'kurikulum'),
      dasar('Mata kuliah', 'mata-kuliah'),
      dasar('Ruang', 'ruang'),
      dasar('Jurusan', 'jurusan'),
      // Staf Akademik sees and edits dosen here, Admin Sistem manages every employee.
      item('Data dasar', ['staf_akademik', 'admin_sistem'])(employeesLabel(roles), 'pegawai'),
      read('Kemahasiswaan')('Magang', 'magang'),
      km('Wisuda', 'wisuda'),
      read('Kemitraan')('Mitra', 'mitra'),
      admin('Pengaturan dokumen', 'pengaturan-dokumen'),
      admin('Pengguna', 'pengguna'),
      admin('Log Audit', 'audit'),
    )
  }
  if (portal === 'dosen') items.push({ label: 'Jadwal', to: `${base}/jadwal` }, { label: 'Kelas kuliah saya', to: `${base}/kelas` }, { label: 'Magang', to: `${base}/magang` }, { label: 'Nilai laporan & TA', to: `${base}/nilai` })
  if (portal === 'mahasiswa') items.push({ label: 'KRS', to: `${base}/krs` }, { label: 'Jadwal', to: `${base}/jadwal` }, { label: 'Absensi', to: `${base}/absensi` }, { label: 'Nilai', to: `${base}/nilai` }, { label: 'Data diri', to: `${base}/data-diri` })
  return items.filter((i) => !i.roles || i.roles.some((r) => roles.includes(r)))
}
