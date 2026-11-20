import { expect, test } from 'vitest'
import { formatSlot, groupByDay, hourRange, placeInLanes, slotEntries, slotTimeError, weekError, findClashes, clashLine, blocksOverlapped, lamaOptions, slotFor, isBlockSlot } from './schedule'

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

test('findClashes names a kelas, dosen or room used twice at once, and only then', () => {
  const sari = { id: 'd1', name: 'Bu Sari' }
  const cls = (id: string, kelas: string, lecturers: { id: string; name: string }[], slots: { day: number; startsAt: string; endsAt: string; roomId: string | null }[]) => ({
    id, title: id, kelas: { id: kelas, name: `Kelas ${kelas}` }, lecturers, slots: slots.map((s) => ({ ...s, room: s.roomId && `Ruang ${s.roomId}` })),
  })
  const clashes = findClashes([
    cls('MK1', 'A', [sari], [{ day: 1, startsAt: '08:00', endsAt: '10:00', roomId: 'r1' }]),
    cls('MK2', 'A', [], [{ day: 1, startsAt: '09:00', endsAt: '11:00', roomId: 'r2' }]),
    cls('MK3', 'B', [sari], [{ day: 1, startsAt: '09:30', endsAt: '10:30', roomId: 'r1' }]),
    // Back to back, another day, or no room: no clash
    cls('MK4', 'B', [sari], [{ day: 1, startsAt: '10:30', endsAt: '12:00', roomId: 'r1' }, { day: 2, startsAt: '08:00', endsAt: '10:00', roomId: null }]),
  ])
  expect(clashes.map((c) => [c.kind, c.who, c.a.id, c.b.id])).toEqual([
    ['kelas', 'Kelas A', 'MK1', 'MK2'],
    ['dosen', 'Bu Sari', 'MK1', 'MK3'],
    ['ruang', 'Ruang r1', 'MK1', 'MK3'],
  ])
  expect(clashLine(clashes[1])).toBe('Dosen Bu Sari: MK1 (Kelas A) dan MK3 (Kelas B), Senin 08:00-10:00 dan 09:30-10:30')
})

test('blocksOverlapped lists the fixed blocks a time touches, half-open', () => {
  expect(blocksOverlapped({ startsAt: '09:00', endsAt: '11:00' })).toEqual([0, 1])
  expect(blocksOverlapped({ startsAt: '17:00', endsAt: '19:00' })).toEqual([])
  expect(blocksOverlapped({ startsAt: '08:00', endsAt: '12:00' })).toEqual([0, 1])
  expect(blocksOverlapped({ startsAt: '10:00', endsAt: '12:00' })).toEqual([1])
})

test('lamaOptions offers 2 blocks only across 08-10/10-12 or 13-15/15-17 when the next is free', () => {
  expect(lamaOptions(1, true)).toEqual([1])
  expect(lamaOptions(0, false)).toEqual([1])
  expect(lamaOptions(0, true)).toEqual([1, 2])
  expect(lamaOptions(2, true)).toEqual([1, 2])
  expect(lamaOptions(3, true)).toEqual([1])
})

test('slotFor builds the slot of a block and its length', () => {
  expect(slotFor(3, 2, 2)).toEqual({ day: 3, startsAt: '13:00', endsAt: '17:00' })
  expect(slotFor(1, 0, 1)).toEqual({ day: 1, startsAt: '08:00', endsAt: '10:00' })
})

test('isBlockSlot is true only on block edges', () => {
  expect(isBlockSlot({ startsAt: '08:00', endsAt: '12:00' })).toBe(true)
  expect(isBlockSlot({ startsAt: '08:30', endsAt: '10:00' })).toBe(false)
  expect(isBlockSlot({ startsAt: '12:00', endsAt: '13:00' })).toBe(false)
  expect(isBlockSlot({ startsAt: '10:00', endsAt: '15:00' })).toBe(false)
  expect(isBlockSlot({ startsAt: '08:00', endsAt: '17:00' })).toBe(false)
  expect(isBlockSlot({ startsAt: '13:00', endsAt: '17:00' })).toBe(true)
  expect(isBlockSlot({ startsAt: '15:00', endsAt: '17:00' })).toBe(true)
  expect(isBlockSlot({ startsAt: '10:00', endsAt: '12:00' })).toBe(true)
})
