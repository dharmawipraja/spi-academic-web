import { expect, test } from 'vitest'
import { resetEmailChoice, userEditBody, userEditSchema } from './user-form'

// SAK-60: a student imported without an email signs in with their NIM; Admin Sistem can still rename or switch the account off
test('an account with no email saves with the box left empty, and the save leaves email out', () => {
  const none = userEditSchema(false)
  expect(none.safeParse({ name: 'Budi', email: '', isActive: false }).success).toBe(true)
  expect(none.safeParse({ name: 'Budi', email: 'budi@contoh.id', isActive: true }).success).toBe(true)
  expect(none.safeParse({ name: 'Budi', email: 'budi', isActive: true }).success).toBe(false)
  expect(userEditBody({ name: 'Budi', email: '', isActive: false })).toEqual({ name: 'Budi', isActive: false })
  expect(userEditBody({ name: 'Budi', email: 'budi@contoh.id', isActive: true })).toEqual({ name: 'Budi', email: 'budi@contoh.id', isActive: true })
})

test('an account with an email keeps needing one', () => {
  const some = userEditSchema(true)
  expect(some.safeParse({ name: 'Budi', email: '', isActive: true }).success).toBe(false)
  expect(some.safeParse({ name: ' ', email: 'budi@contoh.id', isActive: true }).success).toBe(false)
})

test('Reset Kata Sandi offers to email the password, ticked for an account that can sign in with it', () => {
  expect(resetEmailChoice({ email: 'budi@contoh.id', isActive: true })).toEqual({ possible: true, ticked: true, hint: null })
})

test('a switched-off account starts unticked and one without an email cannot be ticked, each saying why', () => {
  expect(resetEmailChoice({ email: 'budi@contoh.id', isActive: false })).toEqual({ possible: true, ticked: false, hint: expect.stringContaining('nonaktif') })
  expect(resetEmailChoice({ email: null, isActive: true })).toEqual({ possible: false, ticked: false, hint: expect.stringContaining('belum punya email') })
  expect(resetEmailChoice({ email: null, isActive: false })).toMatchObject({ possible: false, ticked: false })
})
