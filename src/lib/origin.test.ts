import { describe, expect, it } from 'vitest'
import { originLabel, programOriginLabel } from './origin'

const o = (kind: 'baru' | 'lanjut' | 'sebelum_sistem', fromLevel: 'd1' | null, fromStatus: 'lulus' | 'naik_program' | null) => ({ kind, fromLevel, fromStatus, fromProfileId: null })

describe('originLabel', () => {
  it('names each origin', () => {
    expect(originLabel(o('baru', null, null))).toBe('Baru')
    expect(originLabel(o('lanjut', 'd1', 'lulus'))).toBe('Lanjut dari D1 (Lulus)')
    expect(originLabel(o('lanjut', 'd1', 'naik_program'))).toBe('Lanjut dari D1 (Naik program)')
    expect(originLabel(o('sebelum_sistem', 'd1', null))).toBe('Lanjut dari D1 (sebelum sistem)')
  })
})

describe('programOriginLabel', () => {
  const entry = (id: string, level: 'd1' | 'd2' | 'd3', status: 'in_house' | 'lulus' | 'naik_program', cameFromLevel: 'd1' | 'd2' | null = null) => ({ id, level, status, cameFromLevel })

  it('reads a later entry\'s asal off the entry before it', () => {
    const chain = [entry('a', 'd1', 'lulus'), entry('b', 'd2', 'naik_program'), entry('c', 'd3', 'in_house')]
    expect(chain.map((_, i) => programOriginLabel(chain, i))).toEqual(['Baru', 'Lanjut dari D1 (Lulus)', 'Lanjut dari D2 (Naik program)'])
  })

  it('gives the first entry its program before the system', () => {
    const chain = [entry('a', 'd2', 'naik_program', 'd1'), entry('b', 'd3', 'in_house')]
    expect(chain.map((_, i) => programOriginLabel(chain, i))).toEqual(['Lanjut dari D1 (sebelum sistem)', 'Lanjut dari D2 (Naik program)'])
  })
})
