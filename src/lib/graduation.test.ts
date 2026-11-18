import { expect, test } from 'vitest'
import { ceremonyPassed, fromWitaInput, isPastDeadline, toWitaInput } from './graduation'

test('Pendaftaran tutup is a WITA date', () => {
  expect(isPastDeadline('2027-03-31', new Date('2027-03-31T15:59:00Z'))).toBe(false) // 23:59 WITA
  expect(isPastDeadline('2027-03-31', new Date('2027-03-31T16:00:00Z'))).toBe(true) // 00:00 WITA, the next day
  // A round can be closed from the moment its ceremony starts; with no date, never
  expect([ceremonyPassed(null), ceremonyPassed('2027-06-12T01:00:00.000Z', new Date('2027-06-12T00:59:00Z')), ceremonyPassed('2027-06-12T01:00:00.000Z', new Date('2027-06-12T01:00:00Z'))]).toEqual([false, false, true])
})

test('the ceremony time is typed and shown in WITA', () => {
  expect(toWitaInput('2027-06-12T01:00:00.000Z')).toBe('2027-06-12T09:00')
  expect(fromWitaInput('2027-06-12T09:00')).toBe('2027-06-12T09:00:00+08:00')
  expect(toWitaInput(null)).toBe('')
  expect(fromWitaInput('')).toBeNull()
})
