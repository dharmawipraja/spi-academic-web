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
  expect(navItems('manajemen', ['pimpinan']).map((i) => i.label)).toEqual(['Beranda'])
  expect(navItems('manajemen', ['staf_akademik']).map((i) => i.label)).toEqual(['Beranda', 'Semester', 'Kelas', 'Mahasiswa', 'Jadwal', 'Kurikulum', 'Mata kuliah', 'Ruang', 'Jurusan', 'Pegawai', 'Magang', 'Wisuda', 'Mitra'])
  expect(navItems('manajemen', ['admin_sistem']).map((i) => i.label)).toEqual(['Beranda', 'Pegawai', 'Pengguna', 'Log Audit'])
  expect(navItems('manajemen', ['pimpinan', 'dosen']).map((i) => i.label)).toEqual(['Beranda'])
  expect(navItems('dosen', ['dosen']).map((i) => i.to)).toEqual(['/dosen', '/dosen/jadwal', '/dosen/kelas', '/dosen/magang'])
  expect(navItems('mahasiswa', ['mahasiswa']).map((i) => i.to)).toEqual(['/mahasiswa', '/mahasiswa/krs', '/mahasiswa/jadwal'])
})

test('menu groups for staf_akademik and admin_sistem', () => {
  const staf = navGroups(navItems('manajemen', ['staf_akademik']))
  expect(staf.map((g) => g.group)).toEqual([null, 'Setiap semester', 'Data dasar', 'Kemahasiswaan', 'Kemitraan'])
  expect(staf[0].items.map((i) => i.label)).toEqual(['Beranda'])
  expect(staf[1].items.map((i) => i.label)).toEqual(['Semester', 'Kelas', 'Mahasiswa', 'Jadwal'])
  expect(staf[2].items.map((i) => i.label)).toEqual(['Kurikulum', 'Mata kuliah', 'Ruang', 'Jurusan', 'Pegawai'])
  expect(staf[3].items.map((i) => i.label)).toEqual(['Magang', 'Wisuda'])
  expect(staf[4].items.map((i) => i.label)).toEqual(['Mitra'])
  expect(staf[1].items.map((i) => i.to)).toEqual(['/manajemen/semester', '/manajemen/kelas', '/manajemen/mahasiswa', '/manajemen/jadwal'])
  const admin = navGroups(navItems('manajemen', ['admin_sistem']))
  expect(admin.map((g) => g.group)).toEqual([null, 'Data dasar', 'Pengaturan'])
  expect(admin[1].items.map((i) => i.label)).toEqual(['Pegawai'])
  expect(admin[2].items.map((i) => i.label)).toEqual(['Pengguna', 'Log Audit'])
})
