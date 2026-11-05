import { expect, test } from 'vitest'
import { formatSlot, groupByDay, slotEntries, slotTimeError } from './schedule'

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
