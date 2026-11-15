import { describe, expect, it } from 'vitest'
import { canCancelContinue, canContinue, levelsAbove } from './student-form'

type S = Parameters<typeof canContinue>[0]
const base = { status: 'in_house', level: 'd1', hasLaterProgram: false, origin: { kind: 'baru' }, ojtPartner: null, supervisor: null, graduation: null } as unknown as S
const s = (o: object) => ({ ...base, ...o }) as S

describe('levelsAbove', () => {
  it('lists the higher programs', () => {
    expect(levelsAbove('d1')).toEqual(['d2', 'd3'])
    expect(levelsAbove('d2')).toEqual(['d3'])
    expect(levelsAbove('d3')).toEqual([])
  })
})

describe('canContinue', () => {
  it('is true for In house, Cuti and Lulus below D3', () => {
    for (const status of ['in_house', 'cuti', 'lulus']) expect(canContinue(s({ status }))).toBe(true)
  })
  it('is false for Training, Keluar, Naik program, D3 and a student with a later program', () => {
    for (const status of ['training', 'keluar', 'naik_program']) expect(canContinue(s({ status }))).toBe(false)
    expect(canContinue(s({ level: 'd3' }))).toBe(false)
    expect(canContinue(s({ hasLaterProgram: true }))).toBe(false)
  })
})

describe('canCancelContinue', () => {
  const lanjut = { origin: { kind: 'lanjut' } }
  it('is true only for an untouched In house continued entry', () => {
    expect(canCancelContinue(s(lanjut))).toBe(true)
    expect(canCancelContinue(s({}))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, status: 'cuti' }))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, hasLaterProgram: true }))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, ojtPartner: { id: 'x' } }))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, supervisor: { id: 'x' } }))).toBe(false)
    expect(canCancelContinue(s({ ...lanjut, graduation: { roundId: null } }))).toBe(false)
  })
})
