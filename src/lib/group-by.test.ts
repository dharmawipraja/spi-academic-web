import { expect, test } from 'vitest'
import { groupBy } from './group-by'

test('groups by key in the order each key first appears, items keeping their order', () => {
  const rows = [
    { k: 'b', n: 1 },
    { k: 'a', n: 2 },
    { k: 'b', n: 3 },
  ]
  expect([...groupBy(rows, (r) => r.k)]).toEqual([
    ['b', [rows[0], rows[2]]],
    ['a', [rows[1]]],
  ])
})

test('no items, no groups', () => {
  expect(groupBy([], String).size).toBe(0)
})
