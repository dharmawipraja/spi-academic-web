import { expect, test } from 'vitest'
import type { WeekMeeting } from './dosen-home'
import { absensiToFill, meetingsOn, nilaiToFinish } from './dosen-home'
import { nowWitaTime } from './format'

const m = (over: Partial<WeekMeeting>): WeekMeeting => ({
  id: 'm', offeringId: 'o', number: 1, originalDate: '2027-03-15', originalStartsAt: '08:00', date: '2027-03-15', startsAt: '08:00', endsAt: '10:00',
  room: null, lecturers: [], edited: false, cancelledReason: null, needsCheck: false, paired: true, makeUpReason: null, changes: [], attendance: null,
  offering: { id: 'o', course: { id: 'c', code: 'MK101', name: 'Bahasa Inggris' }, cohort: { id: 'k', name: 'FBS2-26A' } },
  ...over,
})

test('meetingsOn: the day\'s meetings, cancelled ones too, by start time', () => {
  const items = [
    m({ id: 'late', date: '2027-03-15', startsAt: '13:00' }),
    m({ id: 'other day', date: '2027-03-16' }),
    m({ id: 'early', date: '2027-03-15', startsAt: '08:00', cancelledReason: 'Libur' }),
  ]
  expect(meetingsOn(items, '2027-03-15').map((x) => x.id)).toEqual(['early', 'late'])
})

test('absensiToFill: held meetings whose absensi isn\'t complete, newest first; today\'s only once started', () => {
  const items = [
    m({ id: 'today later', date: '2027-03-15', startsAt: '13:00', attendance: { filled: 0, listed: 20 } }),
    m({ id: 'empty', date: '2027-03-08', attendance: { filled: 0, listed: 20 } }),
    m({ id: 'complete', date: '2027-03-01', attendance: { filled: 20, listed: 20 } }),
    m({ id: 'partial', date: '2027-03-01', startsAt: '10:00', attendance: { filled: 12, listed: 20 } }),
    m({ id: 'nobody listed', date: '2027-03-01', attendance: { filled: 0, listed: 0 } }),
    m({ id: 'cancelled', date: '2027-03-02', cancelledReason: 'Libur', attendance: null }),
    m({ id: 'today started', date: '2027-03-15', startsAt: '08:00', attendance: { filled: 0, listed: 20 } }),
  ]
  expect(absensiToFill(items, '2027-03-15', '09:30').map((x) => x.id)).toEqual(['today started', 'empty', 'partial'])
})

test('nilaiToFinish: classes of a closed semester whose nilai isn\'t complete; a running semester\'s wait', () => {
  const o = (id: string, termClosed: boolean, nilaiComplete: number, nilaiTotal: number) => ({ id, termClosed, nilaiComplete, nilaiTotal })
  expect(nilaiToFinish([o('running', false, 0, 20), o('closed open', true, 12, 24), o('closed done', true, 24, 24), o('closed empty class', true, 0, 0)]).map((x) => x.id)).toEqual(['closed open'])
})

test('nowWitaTime is the WITA clock as HH:MM', () => {
  expect(nowWitaTime(new Date('2026-12-31T16:30:00Z'))).toBe('00:30')
  expect(nowWitaTime(new Date('2026-12-31T05:05:00Z'))).toBe('13:05')
})
