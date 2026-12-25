import { expect, test } from 'vitest'
import { countOf, emptyPick, forFilter, knownRows, pageToggled, pickedOnly, toggled, without } from './row-selection'

type Row = { id: string; status: string }
const row = (id: string, status = 'in_house'): Row => ({ id, status })
const page = (...rows: Row[]) => new Map(rows.map((r) => [r.id, r]))
const picked = (ids: string[], all = false, key = 'f1') => ({ key, rows: page(...ids.map((id) => row(id))), all })
const ids = (rows: Map<string, unknown>) => [...rows.keys()]

test('ticks belong to one search and filter: another filter starts with none, the same keeps them', () => {
  const p = picked(['a', 'b'])
  expect(forFilter(p, 'f1')).toBe(p)
  expect(forFilter(p, 'f2')).toEqual(emptyPick('f2'))
  expect(forFilter(picked([], true), 'f2').all).toBe(false)
})

test('toggling one row adds it with its data or takes it out, without changing the ticks it was given', () => {
  const ticks = page(row('a'))
  const more = toggled(ticks, 'b', page(row('b', 'lulus')))
  expect([...more]).toEqual([['a', row('a')], ['b', row('b', 'lulus')]])
  expect(ids(toggled(ticks, 'a', page(row('a'))))).toEqual([])
  expect(ids(ticks)).toEqual(['a'])
})

test('without: a row acted on alone leaves the ticks; null when it was not ticked, so nothing re-renders', () => {
  expect(ids(without(page(row('a'), row('b')), 'a')!)).toEqual(['b'])
  expect(without(page(row('a')), 'z')).toBeNull()
})

test('the page checkbox ticks or unticks only this page, keeping ticks from other pages with their data', () => {
  const other = page(row('other', 'lulus'))
  const all = pageToggled(other, page(row('a'), row('b')), true)
  expect(ids(all)).toEqual(['other', 'a', 'b'])
  expect(all.get('other')).toEqual(row('other', 'lulus'))
  expect(ids(pageToggled(all, page(row('a'), row('b')), false))).toEqual(['other'])
})

test('the ticks become exactly the skipped rows: ones ticked or on this page keep their data, one never seen is still ticked', () => {
  const next = pickedOnly(page(row('a'), row('b')), ['b', 'c', 'x'], page(row('c', 'cuti')))
  expect([...next]).toEqual([['b', row('b')], ['c', row('c', 'cuti')], ['x', undefined]])
})

test('known rows: a tick on this page reads as the page has it now, one on another page as it was ticked, one never seen is left out', () => {
  const ticks = new Map<string, Row | undefined>([['a', row('a', 'in_house')], ['b', row('b', 'cuti')], ['x', undefined]])
  expect(knownRows(ticks, page(row('a', 'lulus')))).toEqual([row('a', 'lulus'), row('b', 'cuti')])
  // Seen since it was picked, on this page
  expect(knownRows(ticks, page(row('x', 'lulus')))).toEqual([row('a', 'in_house'), row('b', 'cuti'), row('x', 'lulus')])
})

test('the count is the whole filter result when all is picked; Pilih semua is offered only for a fully ticked page with more beyond it', () => {
  expect(countOf(picked(['a', 'b']), ['a', 'b', 'c'], 40)).toEqual({ count: 2, pageSelected: false, canSelectAll: false })
  expect(countOf(picked(['a', 'b']), ['a', 'b'], 40)).toEqual({ count: 2, pageSelected: true, canSelectAll: true })
  expect(countOf(picked(['a', 'b']), ['a', 'b'], 2)).toMatchObject({ canSelectAll: false })
  expect(countOf(picked(['a', 'b'], true), ['a', 'b'], 40)).toEqual({ count: 40, pageSelected: true, canSelectAll: false })
  expect(countOf(picked([]), [], 0)).toMatchObject({ pageSelected: false, canSelectAll: false })
})
