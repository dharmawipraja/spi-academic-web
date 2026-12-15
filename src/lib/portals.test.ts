import { expect, test } from 'vitest'
import { canChangeData, homePathForRoles, isNavActive, navGroups, navItems, portalsForRoles } from './portals'

test('portalsForRoles keeps portal order and merges roles', () => {
  expect(portalsForRoles(['dosen', 'staf_akademik'])).toEqual(['manajemen', 'dosen'])
  expect(portalsForRoles(['pimpinan'])).toEqual(['manajemen'])
  expect(portalsForRoles([])).toEqual([])
})
test('homePathForRoles picks the first portal or the no-access page', () => {
  expect(homePathForRoles(['mahasiswa'])).toBe('/mahasiswa')
  expect(homePathForRoles(['calon_mahasiswa'])).toBe('/pendaftaran')
  expect(homePathForRoles([])).toBe('/tidak-ada-akses')
})
test('navItems shows master data to Staf Akademik, Dosen to Staf Akademik and Pegawai to Admin Sistem', () => {
  expect(navItems('manajemen', ['pimpinan']).map((i) => i.label)).toEqual(['Beranda', 'Mahasiswa', 'Kelas kuliah & jadwal', 'Magang', 'Mitra'])
  expect(navItems('manajemen', ['staf_akademik']).map((i) => i.label)).toEqual(['Beranda', 'Semester', 'Kelas', 'Mahasiswa', 'Kelas kuliah & jadwal', 'Kurikulum', 'Mata kuliah', 'Ruang', 'Jurusan', 'Dosen', 'Magang', 'Wisuda', 'Mitra'])
  expect(navItems('manajemen', ['admin_sistem']).map((i) => i.label)).toEqual(['Beranda', 'Semester', 'Pegawai', 'Pengaturan dokumen', 'Pengguna', 'Log Audit'])
  expect(navItems('manajemen', ['pimpinan', 'dosen']).map((i) => i.label)).toEqual(['Beranda', 'Mahasiswa', 'Kelas kuliah & jadwal', 'Magang', 'Mitra'])
  expect(navItems('dosen', ['dosen']).map((i) => i.to)).toEqual(['/dosen', '/dosen/jadwal', '/dosen/kelas', '/dosen/magang', '/dosen/nilai'])
  expect(navItems('mahasiswa', ['mahasiswa']).map((i) => i.to)).toEqual(['/mahasiswa', '/mahasiswa/krs', '/mahasiswa/jadwal', '/mahasiswa/absensi', '/mahasiswa/nilai', '/mahasiswa/data-diri'])
})

test('menu groups for staf_akademik and admin_sistem', () => {
  const staf = navGroups(navItems('manajemen', ['staf_akademik']))
  expect(staf.map((g) => g.group)).toEqual([null, 'Setiap semester', 'Data dasar', 'Kemahasiswaan', 'Kemitraan'])
  expect(staf[0]?.items.map((i) => i.label)).toEqual(['Beranda'])
  expect(staf[1]?.items.map((i) => i.label)).toEqual(['Semester', 'Kelas', 'Mahasiswa', 'Kelas kuliah & jadwal'])
  expect(staf[2]?.items.map((i) => i.label)).toEqual(['Kurikulum', 'Mata kuliah', 'Ruang', 'Jurusan', 'Dosen'])
  expect(staf[3]?.items.map((i) => i.label)).toEqual(['Magang', 'Wisuda'])
  expect(staf[4]?.items.map((i) => i.label)).toEqual(['Mitra'])
  expect(staf[1]?.items.map((i) => i.to)).toEqual(['/manajemen/semester', '/manajemen/kelas', '/manajemen/mahasiswa', '/manajemen/jadwal'])
  const admin = navGroups(navItems('manajemen', ['admin_sistem']))
  expect(admin.map((g) => g.group)).toEqual([null, 'Setiap semester', 'Data dasar', 'Pengaturan'])
  expect(admin[1]?.items.map((i) => i.label)).toEqual(['Semester'])
  expect(admin[2]?.items.map((i) => i.label)).toEqual(['Pegawai'])
  expect(admin[3]?.items.map((i) => i.label)).toEqual(['Pengaturan dokumen', 'Pengguna', 'Log Audit'])
  // Only Admin Sistem gets it (owner, 2026-12-08)
  expect(navItems('manajemen', ['staf_akademik']).some((i) => i.to === '/manajemen/pengaturan-dokumen')).toBe(false)
  expect(navItems('manajemen', ['pimpinan']).some((i) => i.to === '/manajemen/pengaturan-dokumen')).toBe(false)
  expect(navItems('dosen', ['dosen']).some((i) => i.to.endsWith('pengaturan-dokumen'))).toBe(false)
})

test('an account with both Staf Akademik and Admin Sistem gets the full Pegawai page', () => {
  const item = navItems('manajemen', ['staf_akademik', 'admin_sistem']).find((i) => i.to === '/manajemen/pegawai')
  expect(item?.label).toBe('Pegawai')
  expect(navItems('manajemen', ['staf_akademik']).find((i) => i.to === '/manajemen/pegawai')?.label).toBe('Dosen')
})

test('Pimpinan reads its pages without the staff group headings; only Staf Akademik changes data', () => {
  expect(navGroups(navItems('manajemen', ['pimpinan'])).map((g) => [g.group, g.items.map((i) => i.label)])).toEqual([[null, ['Beranda', 'Mahasiswa', 'Kelas kuliah & jadwal', 'Magang', 'Mitra']]])
  // Someone with both roles sees each once, where staff look for it
  expect(navItems('manajemen', ['staf_akademik', 'pimpinan']).filter((i) => ['Mahasiswa', 'Magang', 'Mitra'].includes(i.label)).map((i) => i.group)).toEqual(['Setiap semester', 'Kemahasiswaan', 'Kemitraan'])
  expect(canChangeData(['staf_akademik'])).toBe(true)
  expect(canChangeData(['pimpinan'])).toBe(false)
  expect(canChangeData(['pimpinan', 'staf_akademik'])).toBe(true)
})

test('every portal calls its home Beranda, as the staff portal does', () => {
  expect(navItems('dosen', ['dosen'])[0]).toEqual({ label: 'Beranda', to: '/dosen' })
  expect(navItems('mahasiswa', ['mahasiswa'])[0]).toEqual({ label: 'Beranda', to: '/mahasiswa' })
})

test('isNavActive marks the Beranda only on itself and other items on their pages below', () => {
  expect(isNavActive('/manajemen', '/manajemen', '/manajemen')).toBe(true)
  expect(isNavActive('/manajemen', '/manajemen/mahasiswa', '/manajemen')).toBe(false)
  expect(isNavActive('/manajemen/mahasiswa', '/manajemen/mahasiswa/abc', '/manajemen')).toBe(true)
  expect(isNavActive('/manajemen/mahasiswa', '/manajemen/mahasiswa', '/manajemen')).toBe(true)
  expect(isNavActive('/manajemen/kelas', '/manajemen/kelas-kuliah', '/manajemen')).toBe(false)
})
