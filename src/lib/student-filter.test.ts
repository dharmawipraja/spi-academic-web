import { expect, test } from 'vitest'
import { employeeSearch } from './employee-filter'
import { FACETS, studentSearch } from './student-filter'

test('filter options read as the screens show them', () => {
  const name = (k: string, v: string) => FACETS.find((x) => x.key === k)!.name(v)
  expect(name('intakeYear', '2026')).toBe('2026')
  expect(name('level', 'd1')).toBe('D1')
  expect(name('status', 'in_house')).toBe('In house')
  expect(name('payment', 'belum')).toBe('Belum lunas')
  expect(name('gender', 'l')).toBe('Laki-laki')
})

test('a Database Mahasiswa or Pegawai link keeps what it can read and drops the rest', () => {
  const dosen = '0b7e5f7e-2f6a-4c2b-9a51-3c1f0f6a9d10'
  expect(studentSearch.parse({ q: 'ayu', status: ['training'], supervisor: [dosen], sort: 'ojtPartner', page: 2 })).toEqual({ q: 'ayu', status: ['training'], supervisor: [dosen], sort: 'ojtPartner', page: 2 })
  expect(studentSearch.parse({ intakeYear: ['2026-genap'], supervisor: ['not-an-id'], sort: 'password', level: ['d1'] })).toEqual({ level: ['d1'] })
  expect(employeeSearch.parse({ role: ['dosen'], status: ['aktif'], sort: 'status' })).toEqual({ role: ['dosen'], status: ['aktif'], sort: 'status' })
  expect(employeeSearch.parse({ role: ['mahasiswa'] })).toEqual({})
})

test('the three statuses are three filters', () => {
  const facet = (k: string) => FACETS.find((x) => x.key === k)!
  expect(['status', 'wisuda', 'alumni'].map((k) => facet(k).label)).toEqual(['Status perkuliahan', 'Status wisuda', 'Status alumni'])
  expect([facet('status').name('lulus'), facet('wisuda').name('bisa_wisuda'), facet('wisuda').name('keluar_wisuda'), facet('alumni').name('on_board')]).toEqual(['Lulus', 'Bisa wisuda', 'Keluar wisuda', 'Onboard'])
  expect(studentSearch.parse({ status: ['lulus'], wisuda: ['tidak_ikut'], alumni: ['on_board'] })).toEqual({ status: ['lulus'], wisuda: ['tidak_ikut'], alumni: ['on_board'] })
  expect(studentSearch.parse({ status: ['alumni'], wisuda: ['sudah_bayar'], alumni: ['pensiun'] })).toEqual({})
})
