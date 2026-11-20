import { expect, test } from 'vitest'
import { formatSlot, groupByDay, hourRange, placeInLanes, slotEntries, slotTimeError, weekError } from './schedule'

test('formatSlot shows day, times and room', () => {
  expect(formatSlot({ day: 1, startsAt: '07:30', endsAt: '09:00', room: 'Lab Bar' })).toBe('Senin 07:30-09:00, Lab Bar')
  expect(formatSlot({ day: 3, startsAt: '13:00', endsAt: '15:00', room: null })).toBe('Rabu 13:00-15:00')
})

test('groupByDay keeps only days with classes, in order, sorted by start time', () => {
  const g = groupByDay([{ day: 3, startsAt: '13:00', id: 'a' }, { day: 1, startsAt: '10:00', id: 'b' }, { day: 1, startsAt: '07:30', id: 'c' }])
  expect(g.map((d) => [d.label, d.items.map((i) => i.id)])).toEqual([['Senin', ['c', 'b']], ['Rabu', ['a']]])
})

test('slotTimeError flags an end time that is not after the start', () => {
  expect(slotTimeError({ startsAt: '09:00', endsAt: '07:30' })).toBe('Jam selesai harus setelah jam mulai')
  expect(slotTimeError({ startsAt: '09:00', endsAt: '09:00' })).not.toBeNull()
  expect(slotTimeError({ startsAt: '07:30', endsAt: '09:00' })).toBeNull()
  expect(slotTimeError({ startsAt: '', endsAt: '09:00' })).toBeNull()
})

test('slotEntries makes one entry per slot', () => {
  const slot = (day: number) => ({ day, startsAt: '07:30', endsAt: '09:00', room: null })
  const e = slotEntries([{ n: 'A', slots: [slot(1), slot(3)] }, { n: 'B', slots: [] }], (i) => ({ title: i.n, subtitle: 's' }))
  expect(e.map((x) => [x.day, x.title])).toEqual([[1, 'A'], [3, 'A']])
})

test('hourRange keeps 08:00-17:00 and widens for early or late classes', () => {
  expect(hourRange([])).toEqual([8, 17])
  expect(hourRange([{ startsAt: '10:00', endsAt: '12:00' }])).toEqual([8, 17])
  expect(hourRange([{ startsAt: '07:30', endsAt: '09:00' }, { startsAt: '16:00', endsAt: '18:15' }])).toEqual([7, 19])
})

test('placeInLanes puts overlapping classes side by side, and only those', () => {
  const at = (startsAt: string, endsAt: string) => ({ startsAt, endsAt })
  const placed = placeInLanes([at('08:00', '12:00'), at('10:00', '12:00'), at('13:00', '15:00'), at('12:00', '13:00')])
  expect(placed.map((p) => [p.item.startsAt, p.lane, p.lanes])).toEqual([
    ['08:00', 0, 2], ['10:00', 1, 2], // a clash: two lanes
    ['12:00', 0, 1], ['13:00', 0, 1], // touching is not overlapping
  ])
  // A third class after the first ends reuses its lane
  expect(placeInLanes([at('08:00', '10:00'), at('09:00', '12:00'), at('10:00', '11:00')]).map((p) => [p.lane, p.lanes])).toEqual([[0, 2], [1, 2], [0, 2]])
})

test('weekError keeps a class within the campus day and its rows apart', () => {
  const at = (day: number, startsAt: string, endsAt: string) => ({ day, startsAt, endsAt })
  expect(weekError([at(1, '08:00', '10:00'), at(1, '10:00', '12:00'), at(2, '08:00', '12:00')])).toBeNull()
  expect(weekError([at(1, '08:00', '10:00'), at(1, '09:00', '11:00')])).toBe('Dua jadwal kelas kuliah ini bertumpuk pada hari yang sama')
  expect(weekError([at(1, '05:00', '07:00')])).toBe('Jadwal harus di antara jam 06.00 dan 22.00')
  // A row still being typed doesn't count yet
  expect(weekError([at(1, '08:00', '10:00'), { day: 1, startsAt: '09:00', endsAt: '' }])).toBeNull()
})
