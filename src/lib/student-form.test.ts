import { describe, expect, it } from 'vitest'
import { changedFields, parseAmount } from './student-form'

describe('parseAmount', () => {
  it('reads digits and dotted thousands', () => {
    expect(parseAmount('')).toBe(0)
    expect(parseAmount('4500000')).toBe(4500000)
    expect(parseAmount('4.500.000')).toBe(4500000)
  })
  it('rejects anything else', () => {
    for (const s of ['4,5', '-1', '1.5', 'abc', '4.50']) expect(parseAmount(s)).toBeNaN()
  })
})

describe('changedFields', () => {
  it('returns only changed fields, including a cleared kelas', () => {
    expect(changedFields({ a: 1, b: null, c: 'x' }, { a: 1, b: null, c: 'y' })).toEqual({ c: 'y' })
    expect(changedFields({ cohortId: 'k' as string | null }, { cohortId: null })).toEqual({ cohortId: null })
  })
})
