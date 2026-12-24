import { expect, test } from 'vitest'
import type { ClashClass } from './schedule'
import { JAM_ISTIRAHAT, lamaText, jamOf, openParts, textPart, formatSlot, jamRange, groupByDay, hourRange, placeInLanes, slotTimeError, weekError, findClashes, clashLine, blocksOverlapped, lamaOptions, slotFor, jamBlock, isBlockSlot, gridCells, cellKey, slotsWith, jam, slotClashes, pickerRooms, openedSlots, dosenClashes } from './schedule'
import { defined } from './test-support'

test('jamRange writes a time range as every screen does: dots, and an en dash with no spaces', () => {
  expect(jamRange('08:00', '10:00')).toBe('08.00–10.00')
})

test('formatSlot shows day, times and room', () => {
  expect(formatSlot({ day: 1, startsAt: '07:30', endsAt: '09:00', room: 'Lab Bar' })).toBe('Senin 07.30–09.00, Lab Bar')
  expect(formatSlot({ day: 3, startsAt: '13:00', endsAt: '15:00', room: null })).toBe('Rabu 13.00–15.00')
})

test('groupByDay keeps only days with classes, in order, sorted by start time', () => {
  const g = groupByDay([{ day: 3, startsAt: '13:00', id: 'a' }, { day: 1, startsAt: '10:00', id: 'b' }, { day: 1, startsAt: '07:30', id: 'c' }])
  expect(g.map((d) => [d.label, d.items.map((i) => i.id)])).toEqual([['Senin', ['c', 'b']], ['Rabu', ['a']]])
})

test('groupByDay drops a day outside Senin to Minggu and keeps classes with the same start in their order', () => {
  const g = groupByDay([{ day: 8, startsAt: '08:00', id: 'x' }, { day: 0, startsAt: '08:00', id: 'y' }, { day: 2, startsAt: '08:00', id: 'a' }, { day: 2, startsAt: '08:00', id: 'b' }])
  expect(g.map((d) => [d.label, d.items.map((i) => i.id)])).toEqual([['Selasa', ['a', 'b']]])
})

test('slotTimeError flags an end time that is not after the start', () => {
  expect(slotTimeError({ startsAt: '09:00', endsAt: '07:30' })).toBe('Jam selesai harus setelah jam mulai')
  expect(slotTimeError({ startsAt: '09:00', endsAt: '09:00' })).not.toBeNull()
  expect(slotTimeError({ startsAt: '07:30', endsAt: '09:00' })).toBeNull()
  expect(slotTimeError({ startsAt: '', endsAt: '09:00' })).toBeNull()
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
    id, title: id, kelas: { id: kelas, name: `Kelas ${kelas}` }, lecturers, programs: ['d1'], slots: slots.map((s) => ({ ...s, room: s.roomId && `Ruang ${s.roomId}` })),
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
  expect(clashLine(defined(clashes[1]))).toBe('Dosen Bu Sari: MK1 (Kelas A) dan MK3 (Kelas B), Senin 08.00–10.00 dan 09.30–10.30')
})

test('findClashes: two classes of one mixed kelas whose programs share no student are no kelas clash', () => {
  const cls = (id: string, programs?: string[]) => ({ id, title: id, kelas: { id: 'A', name: 'Kelas A' }, lecturers: [], programs, slots: [{ day: 1, startsAt: '08:00', endsAt: '10:00', roomId: null, room: null }] })
  expect(findClashes([cls('MK1', ['d1']), cls('MK2', ['d3'])])).toEqual([])
  expect(findClashes([cls('MK1', ['d1', 'd3']), cls('MK2', ['d3'])]).map((c) => c.kind)).toEqual(['kelas'])
  // Programs not known (Pimpinan can't read the kurikulum, or it hasn't loaded) or none: no kelas clash is claimed
  expect(findClashes([cls('MK1', ['d1']), cls('MK2')])).toEqual([])
  expect(findClashes([cls('MK1'), cls('MK2')])).toEqual([])
  expect(findClashes([cls('MK1', []), cls('MK2', [])])).toEqual([])
})

test('findClashes: with the programs unknown, a dosen or room shared by two classes of one kelas is still a clash', () => {
  const sari = [{ id: 'd', name: 'Bu Sari' }]
  const cls = (id: string) => ({ id, title: id, kelas: { id: 'A', name: 'Kelas A' }, lecturers: sari, slots: [{ day: 1, startsAt: '08:00', endsAt: '10:00', roomId: 'r', room: 'Lab' }] })
  expect(findClashes([cls('MK1'), cls('MK2')]).map((c) => c.kind)).toEqual(['dosen', 'ruang'])
})

test('blocksOverlapped lists the fixed blocks a time touches, half-open', () => {
  expect(blocksOverlapped({ startsAt: '10:00', endsAt: '12:00' })).toEqual([0, 1])
  expect(blocksOverlapped({ startsAt: '10:30', endsAt: '11:00' })).toEqual([]) // the break between them
  expect(blocksOverlapped({ startsAt: '17:00', endsAt: '19:00' })).toEqual([])
  expect(blocksOverlapped({ startsAt: '08:00', endsAt: '12:00' })).toEqual([0, 1])
  expect(blocksOverlapped({ startsAt: '11:00', endsAt: '12:30' })).toEqual([1])
})

test('lamaOptions offers 2 blocks only within the morning or the afternoon when the next is free', () => {
  expect(lamaOptions(1, true)).toEqual([1])
  expect(lamaOptions(0, false)).toEqual([1])
  expect(lamaOptions(0, true)).toEqual([1, 2])
  expect(lamaOptions(2, true)).toEqual([1, 2])
  expect(lamaOptions(3, true)).toEqual([1])
})

test('slotFor builds the slot of a block and its length', () => {
  expect(slotFor(3, 2, 2)).toEqual({ day: 3, startsAt: '13:30', endsAt: '17:00' })
  expect(slotFor(1, 0, 1)).toEqual({ day: 1, startsAt: '09:00', endsAt: '10:30' })
})

test('isBlockSlot is true only on block edges', () => {
  expect(isBlockSlot({ startsAt: '09:00', endsAt: '10:30' })).toBe(true)
  expect(isBlockSlot({ startsAt: '09:00', endsAt: '12:30' })).toBe(true)
  expect(isBlockSlot({ startsAt: '13:30', endsAt: '17:00' })).toBe(true)
  expect(isBlockSlot({ startsAt: '15:30', endsAt: '17:00' })).toBe(true)
  expect(isBlockSlot({ startsAt: '08:00', endsAt: '10:00' })).toBe(false)
  expect(isBlockSlot({ startsAt: '10:30', endsAt: '11:00' })).toBe(false)
  expect(isBlockSlot({ startsAt: '11:00', endsAt: '15:00' })).toBe(false)
  expect(isBlockSlot({ startsAt: '09:00', endsAt: '17:00' })).toBe(false)
})

const slot = (day: number, startsAt: string, endsAt: string, roomId: string | null = null) => ({ day, startsAt, endsAt, roomId, room: roomId })

test('gridCells puts a slot in every block it overlaps and the rest under the grid', () => {
  const a = { id: 'a', slots: [slot(1, '08:00', '12:00'), slot(2, '10:00', '12:00')] }
  const b = { id: 'b', slots: [slot(1, '09:00', '10:00'), slot(1, '17:00', '19:00'), slot(7, '08:00', '10:00'), slot(3, '12:30', '13:30')] }
  const { cells, outside } = gridCells([a, b])
  const at = (day: number, block: number) => (cells.get(cellKey(day, block)) ?? []).map((p) => `${p.item.id}${p.index}`)
  expect(at(1, 0)).toEqual(['a0', 'b0'])
  expect(at(1, 1)).toEqual(['a0'])
  expect(at(2, 0)).toEqual(['a1'])
  expect(at(2, 1)).toEqual(['a1'])
  expect(at(1, 2)).toEqual([])
  // 17:00-19:00, a Minggu slot and one inside the break touch no block of the grid
  expect(outside.map((p) => `${p.item.id}${p.index}`)).toEqual(['b1', 'b2', 'b3'])
})

test('slotsWith adds, replaces or removes one row and keeps the others, in the API body shape', () => {
  const rows = [slot(1, '08:00', '10:00', 'r1'), slot(3, '13:00', '15:00')]
  const next = { day: 5, startsAt: '10:00', endsAt: '12:00', roomId: 'r2' }
  expect(slotsWith(rows, null, next)).toEqual([
    { day: 1, startsAt: '08:00', endsAt: '10:00', roomId: 'r1' },
    { day: 3, startsAt: '13:00', endsAt: '15:00', roomId: null },
    next,
  ])
  expect(slotsWith(rows, 1, next)).toEqual([{ day: 1, startsAt: '08:00', endsAt: '10:00', roomId: 'r1' }, next])
  expect(slotsWith(rows, 0, null)).toEqual([{ day: 3, startsAt: '13:00', endsAt: '15:00', roomId: null }])
})

test('jam writes a time the way the screens say it', () => {
  expect(jam('08:00')).toBe('08.00')
})

test('slotClashes keeps only the clashes of one slot of one class', () => {
  const k = { id: 'k', name: 'FBS A' }
  const dosen = [{ id: 'd', name: 'Bu Sari' }]
  const a = { id: 'a', title: 'A', kelas: k, lecturers: dosen, slots: [slot(1, '08:00', '10:00'), slot(2, '08:00', '10:00')] }
  const b = { id: 'b', title: 'B', kelas: { id: 'k2', name: 'FBP A' }, lecturers: dosen, slots: [slot(1, '09:00', '11:00')] }
  const all = findClashes([a, b])
  expect(slotClashes(all, 'a', defined(a.slots[0])).map((c) => c.kind)).toEqual(['dosen'])
  expect(slotClashes(all, 'b', defined(b.slots[0])).map((c) => c.kind)).toEqual(['dosen'])
  expect(slotClashes(all, 'a', defined(a.slots[1]))).toEqual([])
})

test('findClashes on dates: the same room on one date clashes, on two dates it does not; clashLine names the date', () => {
  const one = (id: string, day: string, roomId: string): ClashClass => ({ id, title: id, kelas: { id: `k${id}`, name: `K${id}` }, lecturers: [], slots: [{ day, startsAt: '08:00', endsAt: '10:00', roomId, room: 'Lab' }] })
  const same = findClashes([one('a', '2027-03-15', 'r'), one('b', '2027-03-15', 'r')])
  expect(same.map((c) => c.kind)).toEqual(['ruang'])
  expect(clashLine(defined(same[0]))).toBe('Ruang Lab: a (Ka) dan b (Kb), Senin 15 Mar 08.00–10.00 dan 08.00–10.00')
  expect(findClashes([one('a', '2027-03-15', 'r'), one('b', '2027-03-22', 'r')])).toEqual([])
})

test('pickerRooms: the active rooms, plus a switched-off room the row already has, once and marked', () => {
  const active = [{ id: 'a', name: 'Ruang 101' }]
  expect(pickerRooms(active, [{ roomId: 'a', room: 'Ruang 101' }, { roomId: 'x', room: 'Dapur lama' }, { roomId: 'x', room: 'Dapur lama' }, { roomId: null, room: null }])).toEqual([
    { id: 'a', name: 'Ruang 101', inactive: false },
    { id: 'x', name: 'Dapur lama', inactive: true },
  ])
  expect(pickerRooms(undefined, [{ roomId: 'a', room: 'Ruang 101' }])).toEqual([{ id: 'a', name: 'Ruang 101', inactive: false }])
})

test('openedSlots: the block panel builds Hapus, Simpan and before from the slots as it opened, not a list refetched since', () => {
  const rabu = { day: 3, startsAt: '07:30', endsAt: '09:00', roomId: 'r1' }
  const senin = { day: 1, startsAt: '07:30', endsAt: '09:00', roomId: 'r2' }
  // Opened on Rabu at index 0; another staff added Senin, and a focus refetch sorted it first
  const opened = new Map([['x', [rabu]]])
  const live = { id: 'x', slots: [senin, rabu] }
  const before = openedSlots(opened, live)
  expect(before).toEqual([rabu])
  expect(slotsWith(before, 0, null)).toEqual([])
  const later = { ...rabu, startsAt: '13:00', endsAt: '14:30' }
  expect(slotsWith(before, 0, later)).toEqual([later])
  // A class made after the panel opened has no snapshot: its live list
  expect(openedSlots(opened, { id: 'y', slots: [senin] })).toEqual([senin])
})

// SAK-102: picking a dosen warns of a clash in the row, as the jadwal does: the class's slots with the picked dosen,
// against every other class of the term
test('dosenClashes: the clashes a class gets with the picked dosen', () => {
  const sari = { id: 'u1', name: 'Bu Sari' }
  const made = { id: 'u2', name: 'Pak Made' }
  const slot = (startsAt: string, endsAt: string) => ({ day: 1, startsAt, endsAt, roomId: null, room: null })
  const cls = (id: string, lecturers: { id: string; name: string }[], slots = [slot('08:00', '10:00')]): ClashClass => ({ id, title: `MK ${id}`, kelas: { id: `k${id}`, name: `K${id}` }, lecturers, slots })
  const term = [cls('a', []), cls('b', [sari]), cls('c', [made], [slot('10:00', '12:00')])]
  expect(dosenClashes(term, 'a', [sari]).map(clashLine)).toEqual(['Dosen Bu Sari: MK a (Ka) dan MK b (Kb), Senin 08.00–10.00 dan 08.00–10.00'])
  // Back to back is no clash, and a class with no jadwal has none
  expect(dosenClashes(term, 'a', [made])).toEqual([])
  expect(dosenClashes([cls('a', [], []), cls('b', [sari])], 'a', [sari])).toEqual([])
  // Only the picked class's clashes: two other classes sharing a dosen aren't this row's
  expect(dosenClashes([...term, cls('d', [sari])], 'a', [made])).toEqual([])
})

test('jamBlock: the four jam kuliah blocks by index; any other index is a bug and throws', () => {
  expect([0, 1, 2, 3].map((b) => jamRange(jamBlock(b).startsAt, jamBlock(b).endsAt))).toEqual(['09.00–10.30', '11.00–12.30', '13.30–15.00', '15.30–17.00'])
  // Each break sits right after a block, which is where the jadwal grid draws it
  expect(JAM_ISTIRAHAT.map((r) => [0, 1, 2, 3].find((b) => jamBlock(b).endsAt === r.startsAt && jamBlock(b + 1).startsAt === r.endsAt))).toEqual([0, 1, 2])
  expect([lamaText(slotFor(1, 0, 1), 1), lamaText(slotFor(1, 0, 2), 2)]).toEqual(['1,5 jam', '3,5 jam termasuk istirahat'])
  expect(() => jamBlock(4)).toThrow(RangeError)
  expect(() => jamBlock(-1)).toThrow(RangeError)
  expect(() => slotFor(1, 3, 2)).toThrow(RangeError)
})

test('textPart puts a class\'s text in a part of it no break covers', () => {
  const at = (startsAt: string, endsAt: string) => textPart(openParts({ startsAt, endsAt }, JAM_ISTIRAHAT))
  // Minutes from midnight. No break inside: the whole class; the Kalender writes its times with a dot
  expect(at('09:00', '10:30')).toEqual([540, 630])
  expect(at('09.00', '10.30')).toEqual([540, 630])
  // The first part of an hour or more
  expect(at('09:00', '12:30')).toEqual([540, 630])
  expect(at('13:30', '17:00')).toEqual([810, 900])
  // Half an hour before the break is too little; one starting in a break starts its text after it
  expect(at('10:00', '12:00')).toEqual([660, 720])
  expect(at('13:00', '15:00')).toEqual([810, 900])
  // No part of an hour: the longest
  expect(at('10:15', '11:45')).toEqual([660, 705])
  // Wholly inside a break: none
  expect(at('12:30', '13:30')).toBeUndefined()
  expect(textPart(openParts({ startsAt: '10:00', endsAt: '12:00' }, []))).toEqual([600, 720])
})

test('openParts cuts a class at the breaks', () => {
  expect(openParts({ startsAt: '09:00', endsAt: '17:00' }, JAM_ISTIRAHAT)).toEqual([[540, 630], [660, 750], [810, 900], [930, 1020]])
  expect(openParts({ startsAt: '10:45', endsAt: '12:45' }, JAM_ISTIRAHAT)).toEqual([[660, 750]])
  expect(openParts({ startsAt: '12:30', endsAt: '13:30' }, JAM_ISTIRAHAT)).toEqual([])
})

test('jamOf writes minutes from midnight with a dot', () => {
  expect([540, 630, 1020].map(jamOf)).toEqual(['09.00', '10.30', '17.00'])
})
