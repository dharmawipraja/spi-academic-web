import { describe, expect, it } from 'vitest'
import { originLabel } from './origin'

const o = (kind: 'baru' | 'lanjut' | 'sebelum_sistem', fromLevel: 'd1' | null, fromStatus: 'lulus' | 'naik_program' | null) => ({ kind, fromLevel, fromStatus, fromProfileId: null })

describe('originLabel', () => {
  it('names each origin', () => {
    expect(originLabel(o('baru', null, null))).toBe('Baru')
    expect(originLabel(o('lanjut', 'd1', 'lulus'))).toBe('Lanjut dari D1 (Lulus)')
    expect(originLabel(o('lanjut', 'd1', 'naik_program'))).toBe('Lanjut dari D1 (Naik program)')
    expect(originLabel(o('sebelum_sistem', 'd1', null))).toBe('Lanjut dari D1 (sebelum sistem)')
  })
})
