import { describe, expect, it } from 'vitest'
import { summarizeBulk } from './bulk-result'

const why = { not_training: 'tidak sedang magang' }

describe('summarizeBulk', () => {
  it('toast when nothing skipped', () => {
    expect(summarizeBulk({ changed: 3, skipped: [] }, why)).toEqual({ kind: 'toast', changed: 3 })
  })

  it('dialog lists each skipped student with its reason text', () => {
    const r = summarizeBulk(
      { changed: 1, skipped: [{ nim: '1', name: 'Ayu', reason: 'not_training' }] },
      why,
    )
    expect(r).toEqual({
      kind: 'dialog',
      changed: 1,
      skipped: [{ nim: '1', name: 'Ayu', why: 'tidak sedang magang' }],
    })
  })

  it('unknown reason falls back', () => {
    const r = summarizeBulk({ changed: 0, skipped: [{ nim: '2', name: 'Budi' }, { nim: '3', name: 'Cici', reason: 'x' }] }, why)
    expect(r).toMatchObject({
      kind: 'dialog',
      skipped: [{ why: 'tidak bisa diubah' }, { why: 'tidak bisa diubah' }],
    })
  })

  it('a caller can name what a skip without a known reason means', () => {
    const r = summarizeBulk({ changed: 0, skipped: [{ nim: '2', name: 'Budi' }, { nim: '3', name: 'Cici', reason: 'not_training' }] }, why, 'Lulus atau Naik program')
    expect(r).toMatchObject({ skipped: [{ why: 'Lulus atau Naik program' }, { why: 'tidak sedang magang' }] })
  })
})
