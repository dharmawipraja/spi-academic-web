import { expect, test } from 'vitest'
import type { Meeting } from './meetings'
import { formatHariTanggal, meetingLabels, usualRoomOf } from './meetings'

const base: Meeting = {
  id: 'm', offeringId: 'o', number: 3, originalDate: '2027-03-15', originalStartsAt: '08:00', date: '2027-03-15', startsAt: '08:00', endsAt: '10:00',
  room: null, lecturers: [], edited: false, cancelledReason: null, needsCheck: false, changes: [],
}

test('formatHariTanggal reads a day as staff say it', () => {
  expect(formatHariTanggal('2027-03-15')).toBe('Senin 15 Mar')
  expect(formatHariTanggal('2027-08-01')).toBe('Minggu 1 Agu')
})

test('meetingLabels says what differs from the weekly jadwal', () => {
  expect(meetingLabels(base)).toEqual([])
  expect(meetingLabels({ ...base, changes: ['ruang'] }, 'Ruang 101')).toEqual(['Ruang diganti (biasanya Ruang 101)'])
  expect(meetingLabels({ ...base, changes: ['ruang'] })).toEqual(['Ruang diganti'])
  expect(meetingLabels({ ...base, changes: ['jam'] })).toEqual(['Jam diubah'])
  expect(meetingLabels({ ...base, changes: ['dosen'] })).toEqual(['Dosen pengganti'])
  expect(meetingLabels({ ...base, cancelledReason: 'Nyepi', number: null })).toEqual(['Batal · Nyepi'])
  expect(meetingLabels({ ...base, needsCheck: true })).toEqual(['Perlu dicek'])
  expect(meetingLabels({ ...base, date: '2027-03-18', changes: ['tanggal', 'jam'] })).toEqual(['Pengganti dari Senin 15 Mar', 'Jam diubah'])
})

test('usualRoomOf finds the weekly row the meeting came from', () => {
  const slots = [{ day: 1, startsAt: '08:00', endsAt: '10:00', room: 'Ruang 101', roomId: 'r1' }, { day: 1, startsAt: '13:00', endsAt: '15:00', room: 'Lab', roomId: 'r2' }]
  expect(usualRoomOf(base, slots)).toBe('Ruang 101')
  expect(usualRoomOf({ ...base, originalStartsAt: '13:00' }, slots)).toBe('Lab')
  expect(usualRoomOf({ ...base, originalDate: '2027-03-17' }, slots)).toBeNull()
})
