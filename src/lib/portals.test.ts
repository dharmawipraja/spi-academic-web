import { expect, test } from 'vitest'
import { homePathForRoles, navGroups, navItems, portalsForRoles } from './portals'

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
test('navItems shows master data to Staf Akademik and Pegawai to Admin Sistem', () => {
  expect(navItems('manajemen', ['pimpinan']).map((i) => i.label)).toEqual(['Dashboard'])
  expect(navItems('manajemen', ['staf_akademik']).map((i) => i.label)).toEqual(['Dashboard', 'Database Mahasiswa', 'Kelas', 'Kelas Kuliah', 'Mata Kuliah', 'Kurikulum', 'Semester', 'Jurusan'])
  expect(navItems('manajemen', ['admin_sistem']).map((i) => i.label)).toEqual(['Dashboard', 'Pegawai', 'Pengguna', 'Log Audit'])
  expect(navItems('manajemen', ['staf_keuangan']).map((i) => i.label)).not.toContain('Kelas Kuliah')
  expect(navItems('dosen', ['dosen']).map((i) => i.to)).toEqual(['/dosen', '/dosen/jadwal', '/dosen/kelas'])
  expect(navItems('mahasiswa', ['mahasiswa']).map((i) => i.to)).toEqual(['/mahasiswa', '/mahasiswa/krs', '/mahasiswa/jadwal'])
})

test('menu groups for staf_akademik and admin_sistem', () => {
  const staf = navGroups(navItems('manajemen', ['staf_akademik']))
  expect(staf.map((g) => g.group)).toEqual([null, 'Akademik'])
  expect(staf[0].items.map((i) => i.label)).toEqual(['Dashboard'])
  expect(staf[1].items).toHaveLength(7)
  expect(staf[1].items[0].label).toBe('Database Mahasiswa')
  const admin = navGroups(navItems('manajemen', ['admin_sistem']))
  expect(admin.map((g) => g.group)).toEqual([null, 'Pengaturan'])
  expect(admin[1].items.map((i) => i.label)).toEqual(['Pegawai', 'Pengguna', 'Log Audit'])
})
