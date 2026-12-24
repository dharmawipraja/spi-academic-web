import { expect, test } from 'vitest'
import type { Meeting } from './meetings'
import { asPengganti, addDays, canReset, fillState, formatHariTanggal, HAS_ABSENSI, hasAbsensi, meetingDateError, meetingLabels, newMeeting, sameClassOverlap, startWeek, usualRoomOf, weekEntries, weekOf } from './meetings'

const base: Meeting = {
  id: 'm', offeringId: 'o', number: 3, originalDate: '2027-03-15', originalStartsAt: '08:00', date: '2027-03-15', startsAt: '08:00', endsAt: '10:00',
  room: null, lecturers: [], edited: false, cancelledReason: null, needsCheck: false, paired: true, makeUpReason: null, changes: [], attendance: null,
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

test('weekOf gives the Senin to Minggu around a day, and addDays steps across months', () => {
  expect(weekOf('2027-03-17')).toEqual({ from: '2027-03-15', to: '2027-03-21' })
  expect(weekOf('2027-03-21')).toEqual({ from: '2027-03-15', to: '2027-03-21' })
  expect(weekOf('2027-03-15')).toEqual({ from: '2027-03-15', to: '2027-03-21' })
  expect(addDays('2027-01-29', 7)).toBe('2027-02-05')
})

test('weekEntries puts a moved meeting at its new date, and faded at its original date when that is in the week too', () => {
  const moved = { ...base, id: 'x', date: '2027-03-18', changes: ['tanggal' as const] }
  expect(weekEntries([base, moved], '2027-03-15', '2027-03-21').map((e) => [e.meeting.id, e.date, e.ghost])).toEqual([['m', '2027-03-15', false], ['x', '2027-03-15', true], ['x', '2027-03-18', false]])
  expect(weekEntries([moved], '2027-03-22', '2027-03-28')).toEqual([])
  expect(weekEntries([{ ...moved, date: '2027-03-24' }], '2027-03-22', '2027-03-28').map((e) => [e.date, e.ghost])).toEqual([['2027-03-24', false]])
})

test('startWeek opens on the week asked for, else this week kept within the semester', () => {
  const term = { startsOn: '2027-08-01', endsOn: '2028-01-31' }
  expect(startWeek('2027-09-08', term, '2027-10-20')).toBe('2027-09-06')
  expect(startWeek(undefined, term, '2027-10-20')).toBe('2027-10-18')
  expect(startWeek(undefined, term, '2027-06-01')).toBe('2027-07-26')
  expect(startWeek(undefined, term, '2028-03-01')).toBe('2028-01-31')
  expect(startWeek('kemarin', undefined, '2027-10-20')).toBe('2027-10-18')
})

test('a make-up names why its first date was cancelled', () => {
  expect(meetingLabels({ ...base, date: '2027-03-18', changes: ['tanggal'], makeUpReason: 'Nyepi' })).toEqual(['Pengganti dari Senin 15 Mar (Nyepi)'])
})

test('startWeek ignores a week in the URL that is not a real date', () => {
  const term = { startsOn: '2027-08-01', endsOn: '2028-01-31' }
  expect(startWeek('2027-13-45', term, '2027-10-20')).toBe('2027-10-18')
  expect(startWeek('2027-02-30', term, '2027-10-20')).toBe('2027-10-18')
})

test('fillState says how a meeting\'s absensi stands', () => {
  expect(fillState({ ...base, attendance: { filled: 21, listed: 24 } })).toBe('21/24 diisi')
  expect(fillState({ ...base, attendance: { filled: 0, listed: 24 } })).toBe('Belum diisi')
  expect(fillState(base)).toBeNull()
  expect(fillState({ ...base, cancelledReason: 'Nyepi' })).toBe('Batal · Nyepi')
})

test('sameClassOverlap: another live meeting of the same class at overlapping times that day, as the API refuses it', () => {
  const at = { id: 'm', offeringId: 'o', date: '2027-03-15', startsAt: '09:00', endsAt: '11:00' }
  const other = { ...base, id: 'n' }
  expect(sameClassOverlap([other], at)?.id).toBe('n')
  expect(sameClassOverlap([{ ...base }], at)).toBeUndefined() // itself
  expect(sameClassOverlap([{ ...other, offeringId: 'p' }], at)).toBeUndefined() // another class: a clash, only warned
  expect(sameClassOverlap([{ ...other, cancelledReason: 'Nyepi' }], at)).toBeUndefined()
  expect(sameClassOverlap([{ ...other, date: '2027-03-16' }], at)).toBeUndefined()
  expect(sameClassOverlap([{ ...other, startsAt: '11:00', endsAt: '12:00' }], at)).toBeUndefined() // touching is fine
})

test('a meeting with absensi stays on its day or an earlier one, inside the semester', () => {
  const held = { ...base, attendance: { filled: 21, listed: 24 } }
  const term = { startsOn: '2027-02-01', endsOn: '2027-07-31' }
  expect(hasAbsensi(held)).toBe(true)
  expect(hasAbsensi({ ...base, attendance: { filled: 0, listed: 24 } })).toBe(false)
  expect(hasAbsensi(base)).toBe(false)
  expect(meetingDateError(held, '2027-03-20', term, '2027-03-16')).toBe('Pertemuan ini sudah ada absensinya, jadi tidak bisa dipindah ke tanggal setelah hari ini.')
  expect(meetingDateError(held, '2027-03-16', term, '2027-03-16')).toBeNull()
  expect(meetingDateError(base, '2027-03-20', term, '2027-03-16')).toBeNull()
  expect(meetingDateError(base, '2027-08-01', term, '2027-03-16')).toBe('Tanggal harus di dalam tanggal semester')
  expect(meetingDateError(base, '2027-08-01', undefined, '2027-03-16')).toBeNull()
  expect(HAS_ABSENSI).toBe('Pertemuan ini sudah ada absensinya. Kosongkan absensinya dulu.')
  // Kembalikan ke jadwal: back to its own day, unless that day is after today and absensi is filled
  expect(canReset({ ...held, originalDate: '2027-03-20' }, '2027-03-16')).toBe(false)
  expect(canReset({ ...held, originalDate: '2027-03-16' }, '2027-03-16')).toBe(true)
  expect(canReset({ ...base, originalDate: '2027-03-20' }, '2027-03-16')).toBe(true)
  // Kept as an extra after its weekday left the jadwal: no row to go back to (the API's MEETING_NO_ROW, SAK-49)
  expect(canReset({ ...base, paired: false }, '2027-03-16')).toBe(false)
})

// SAK-107: an unedited meeting carries the class's dosen as they stood, so one taken off the class since taught it as its own
test('a meeting counts as dosen pengganti teaching only when its dosen were set by hand on a class that is not theirs', () => {
  expect(asPengganti({ edited: true }, false)).toBe(true)
  expect(asPengganti({ edited: false }, false)).toBe(false)
  expect(asPengganti({ edited: true }, true)).toBe(false)
})

test('a meeting outside the weekly jadwal says Tambahan, unless it is still to check', () => {
  const extra = { ...base, edited: true, paired: false }
  expect(meetingLabels(extra)).toEqual(['Tambahan'])
  expect(meetingLabels({ ...extra, needsCheck: true })).toEqual(['Perlu dicek'])
  // One held before its jadwal row went was never changed by hand
  expect(meetingLabels({ ...base, paired: false })).toEqual([])
})

test('Tambah pertemuan opens with the class dosen and its first jadwal row, or empty without a jadwal', () => {
  const lecturers = [{ id: 'd1', name: 'Bu Sari' }]
  const slot = { day: 1, startsAt: '09:00', endsAt: '12:30', room: 'Ruang Kelas A', roomId: 'r1' }
  expect(newMeeting({ id: 'o1', lecturers, slots: [slot] })).toMatchObject({ id: '', date: '', startsAt: '09:00', endsAt: '12:30', room: { id: 'r1', name: 'Ruang Kelas A' }, lecturers })
  expect(newMeeting({ id: 'o1', lecturers: [], slots: [] })).toMatchObject({ startsAt: '', endsAt: '', room: null, lecturers: [] })
})
