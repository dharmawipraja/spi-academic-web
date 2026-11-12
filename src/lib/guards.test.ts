import { expect, test } from 'vitest'
import type { Me } from '@/lib/roles'
import { resolveAccess, safeRedirect } from './guards'

const me = (roles: Me['roles'], mustChangePassword = false): Me => ({ id: '1', name: 'A', email: 'a@spi.test', roles, mustChangePassword })

test('guests go to login with the page they wanted', () => {
  expect(resolveAccess(null, '/manajemen')).toEqual({ redirect: '/login?redirect=%2Fmanajemen' })
  expect(resolveAccess(null, '/login')).toBeNull()
})
test('a pending password change wins over everything else', () => {
  expect(resolveAccess(me(['mahasiswa'], true), '/mahasiswa')).toEqual({ redirect: '/ganti-password' })
  expect(resolveAccess(me(['mahasiswa'], true), '/ganti-password')).toBeNull()
})
test('a normal user can open the change-password page', () => {
  expect(resolveAccess(me(['dosen']), '/ganti-password')).toBeNull()
})
test('users are kept inside their portals and pages', () => {
  expect(resolveAccess(me(['mahasiswa']), '/manajemen')).toEqual({ redirect: '/mahasiswa' })
  expect(resolveAccess(me(['pimpinan']), '/manajemen/pengguna')).toEqual({ redirect: '/manajemen' })
  expect(resolveAccess(me(['admin_sistem']), '/manajemen/pengguna')).toBeNull()
  expect(resolveAccess(me(['staf_akademik']), '/manajemen/pegawai')).toBeNull()
  expect(resolveAccess(me(['pimpinan']), '/manajemen/pegawai')).toEqual({ redirect: '/manajemen' })
  expect(resolveAccess(me(['dosen']), '/login')).toEqual({ redirect: '/dosen' })
  // The router ignores capitals in a path, so the guard does too
  expect(resolveAccess(me(['pimpinan']), '/Manajemen/Mahasiswa')).toEqual({ redirect: '/manajemen' })
  expect(resolveAccess(me(['mahasiswa']), '/MANAJEMEN')).toEqual({ redirect: '/mahasiswa' })
})
test('safeRedirect only allows local paths', () => {
  expect(safeRedirect('/dosen')).toBe('/dosen')
  expect(safeRedirect('//evil.test')).toBeNull()
  expect(safeRedirect('/\\evil.test')).toBeNull()
  expect(safeRedirect('/')).toBe('/')
  expect(safeRedirect('https://evil.test')).toBeNull()
})
