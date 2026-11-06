import { expect, test } from 'vitest'
import { activeChips, clearFilters, emptyFilter, FACETS, removeValue, toggleValue, toQuery } from './student-filter'

test('toggling, chips and the query', () => {
  let f = toggleValue(emptyFilter, 'level', 'd1')
  f = toggleValue(f, 'level', 'd2')
  f = toggleValue(f, 'status', 'in_house')
  expect(activeChips(f)).toEqual([
    { key: 'level', value: 'd1' },
    { key: 'level', value: 'd2' },
    { key: 'status', value: 'in_house' },
  ])
  expect(toQuery({ ...f, search: '  ' })).toEqual({ level: ['d1', 'd2'], status: ['in_house'] })
  expect(toQuery({ ...f, search: ' ayu ' }).search).toBe('ayu')
  expect(toggleValue(f, 'level', 'd1').level).toEqual(['d2'])
  expect(removeValue(f, 'status', 'in_house').status).toEqual([])
  expect(clearFilters({ ...f, search: 'ayu' })).toEqual({ ...emptyFilter, search: 'ayu' })
  const name = (k: string, v: string) => FACETS.find((x) => x.key === k)!.name(v)
  expect(name('angkatan', '2026-genap')).toBe('2026 Genap')
  expect(name('level', 'd1')).toBe('D1')
  expect(name('status', 'in_house')).toBe('In house')
  expect(name('payment', 'belum')).toBe('Belum lunas')
  expect(name('gender', 'l')).toBe('Laki-laki')
  expect(toQuery({ ...emptyFilter, supervisor: ['d-1'] })).toEqual({ supervisor: ['d-1'] })
})
