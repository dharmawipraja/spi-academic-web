import { describe, expect, it } from 'vitest'
import { failedText, ipkText, missingText, numberText } from './transkrip'

describe('transkrip text', () => {
  it('writes numbers with a decimal comma', () => {
    expect(numberText(3)).toBe('3')
    expect(numberText(10.5)).toBe('10,5')
  })
  it('writes IPK with two decimals', () => {
    expect(ipkText(3.7)).toBe('3,70')
    expect(ipkText(3.73)).toBe('3,73')
    expect(ipkText(null)).toBe('-')
  })
  it('says how many nilai are missing, or nothing', () => {
    expect(missingText(0)).toBeNull()
    expect(missingText(2)).toBe('2 nilai belum ada, belum dihitung.')
  })
  it('says how many nilai are 0, not passed, or nothing', () => {
    expect(failedText(0)).toBeNull()
    expect(failedText(1)).toBe('1 nilai tidak lulus (0), belum dihitung.')
  })
})
