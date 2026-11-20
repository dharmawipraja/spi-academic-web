import type { Role } from '@/lib/roles'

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

export type NavGroup = 'Database' | 'Perkuliahan' | 'Kurikulum' | 'Kemahasiswaan' | 'Kemitraan' | 'Pengaturan'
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

export function navItems(portal: PortalKey, roles: Role[]): NavItem[] {
  const base = PORTALS[portal].path
  const items: NavItem[] = [{ label: 'Dashboard', to: base }]
  if (portal === 'manajemen') {
    const staf: Role[] = ['staf_akademik']
    const item = (group: NavGroup, roles: Role[]) => (label: string, path: string): NavItem => ({ label, to: `${base}/${path}`, roles, group })
    // Perkuliahan: what staff do every semester, in that order (later Presensi, Nilai). Kurikulum: what is taught, set up once.
    const kuliah = item('Perkuliahan', staf)
    const kurikulum = item('Kurikulum', staf)
    // Kemahasiswaan: the student's path outside class, in the order it happens (later Pengajuan, Alumni)
    const km = item('Kemahasiswaan', staf)
    const admin = item('Pengaturan', ['admin_sistem'])
    // Database holds the people records, Kelas being a group of students; Staf Akademik looks employees up there, Admin Sistem also manages them.
    items.push(
      item('Database', staf)('Mahasiswa', 'mahasiswa'),
      item('Database', staf)('Kelas', 'kelas'),
      item('Database', ['staf_akademik', 'admin_sistem'])('Pegawai', 'pegawai'),
      kuliah('Semester', 'semester'),
      kuliah('Kelas Kuliah', 'kelas-kuliah'),
      kuliah('Ruang', 'ruang'),
      kurikulum('Mata Kuliah', 'mata-kuliah'),
      kurikulum('Paket Kurikulum', 'kurikulum'),
      kurikulum('Jurusan', 'jurusan'),
      km('Magang', 'magang'),
      km('Wisuda', 'wisuda'),
      item('Kemitraan', staf)('Mitra', 'mitra'),
      admin('Pengguna', 'pengguna'),
      admin('Log Audit', 'audit'),
    )
  }
  if (portal === 'dosen') items.push({ label: 'Jadwal', to: `${base}/jadwal` }, { label: 'Kelas Saya', to: `${base}/kelas` }, { label: 'Magang', to: `${base}/magang` })
  if (portal === 'mahasiswa') items.push({ label: 'KRS', to: `${base}/krs` }, { label: 'Jadwal', to: `${base}/jadwal` })
  return items.filter((i) => !i.roles || i.roles.some((r) => roles.includes(r)))
}
