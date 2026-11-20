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
test('navItems shows master data to Staf Akademik, and Pegawai to both Staf Akademik and Admin Sistem', () => {
  expect(navItems('manajemen', ['pimpinan']).map((i) => i.label)).toEqual(['Dashboard'])
  expect(navItems('manajemen', ['staf_akademik']).map((i) => i.label)).toEqual(['Dashboard', 'Mahasiswa', 'Kelas', 'Pegawai', 'Semester', 'Kelas Kuliah', 'Ruang', 'Mata Kuliah', 'Paket Kurikulum', 'Jurusan', 'Magang', 'Wisuda', 'Mitra'])
  expect(navItems('manajemen', ['admin_sistem']).map((i) => i.label)).toEqual(['Dashboard', 'Pegawai', 'Pengguna', 'Log Audit'])
  expect(navItems('manajemen', ['pimpinan', 'dosen']).map((i) => i.label)).toEqual(['Dashboard'])
  expect(navItems('dosen', ['dosen']).map((i) => i.to)).toEqual(['/dosen', '/dosen/jadwal', '/dosen/kelas', '/dosen/magang'])
  expect(navItems('mahasiswa', ['mahasiswa']).map((i) => i.to)).toEqual(['/mahasiswa', '/mahasiswa/krs', '/mahasiswa/jadwal'])
})

test('menu groups for staf_akademik and admin_sistem', () => {
  const staf = navGroups(navItems('manajemen', ['staf_akademik']))
  expect(staf.map((g) => g.group)).toEqual([null, 'Database', 'Perkuliahan', 'Kurikulum', 'Kemahasiswaan', 'Kemitraan'])
  expect(staf[0].items.map((i) => i.label)).toEqual(['Dashboard'])
  expect(staf[1].items.map((i) => i.label)).toEqual(['Mahasiswa', 'Kelas', 'Pegawai'])
  expect(staf[2].items.map((i) => i.label)).toEqual(['Semester', 'Kelas Kuliah', 'Ruang'])
  expect(staf[3].items.map((i) => i.label)).toEqual(['Mata Kuliah', 'Paket Kurikulum', 'Jurusan'])
  expect(staf[4].items.map((i) => i.label)).toEqual(['Magang', 'Wisuda'])
  expect(staf[5].items.map((i) => i.label)).toEqual(['Mitra'])
  const admin = navGroups(navItems('manajemen', ['admin_sistem']))
  expect(admin.map((g) => g.group)).toEqual([null, 'Database', 'Pengaturan'])
  expect(admin[1].items.map((i) => i.label)).toEqual(['Pegawai'])
  expect(admin[2].items.map((i) => i.label)).toEqual(['Pengguna', 'Log Audit'])
})
