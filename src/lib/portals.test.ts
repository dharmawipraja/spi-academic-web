import { expect, test } from 'vitest'
import { homePathForRoles, navItems, portalsForRoles } from './portals'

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
  expect(navItems('manajemen', ['staf_akademik']).map((i) => i.label)).toEqual(['Dashboard', 'Mahasiswa', 'Kelas', 'Mata Kuliah', 'Kurikulum', 'Semester', 'Jurusan'])
  expect(navItems('manajemen', ['admin_sistem']).map((i) => i.label)).toEqual(['Dashboard', 'Pegawai', 'Pengguna', 'Log Audit'])
  expect(navItems('dosen', ['dosen']).map((i) => i.to)).toEqual(['/dosen'])
})
