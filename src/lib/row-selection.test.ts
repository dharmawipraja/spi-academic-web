import { expect, test } from 'vitest'
import { countOf, emptyPick, forFilter, pageToggled, toggled, without } from './row-selection'

const picked = (ids: string[], all = false, key = 'f1') => ({ key, ids: new Set(ids), all })

test('ticks belong to one search and filter: another filter starts with none, the same keeps them', () => {
  const p = picked(['a', 'b'])
  expect(forFilter(p, 'f1')).toBe(p)
  expect(forFilter(p, 'f2')).toEqual(emptyPick('f2'))
  expect(forFilter(picked([], true), 'f2').all).toBe(false)
})

test('toggling one row adds it or takes it out, without changing the set it was given', () => {
  const ids = new Set(['a'])
  expect([...toggled(ids, 'b')]).toEqual(['a', 'b'])
  expect([...toggled(ids, 'a')]).toEqual([])
  expect([...ids]).toEqual(['a'])
})

test('without: a row acted on alone leaves the ticks; null when it was not ticked, so nothing re-renders', () => {
  expect([...without(new Set(['a', 'b']), 'a')!]).toEqual(['b'])
  expect(without(new Set(['a']), 'z')).toBeNull()
})

test('the page checkbox ticks or unticks only this page, keeping ticks from other pages', () => {
  const ids = new Set(['other'])
  expect([...pageToggled(ids, ['a', 'b'], true)]).toEqual(['other', 'a', 'b'])
  expect([...pageToggled(new Set(['other', 'a', 'b']), ['a', 'b'], false)]).toEqual(['other'])
})

test('the count is the whole filter result when all is picked; Pilih semua is offered only for a fully ticked page with more beyond it', () => {
  expect(countOf(picked(['a', 'b']), ['a', 'b', 'c'], 40)).toEqual({ count: 2, pageSelected: false, canSelectAll: false })
  expect(countOf(picked(['a', 'b']), ['a', 'b'], 40)).toEqual({ count: 2, pageSelected: true, canSelectAll: true })
  expect(countOf(picked(['a', 'b']), ['a', 'b'], 2)).toMatchObject({ canSelectAll: false })
  expect(countOf(picked(['a', 'b'], true), ['a', 'b'], 40)).toEqual({ count: 40, pageSelected: true, canSelectAll: false })
  expect(countOf(picked([]), [], 0)).toMatchObject({ pageSelected: false, canSelectAll: false })
})
