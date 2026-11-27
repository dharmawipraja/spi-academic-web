import { expect, test } from 'vitest'
import { sortRows } from './sort-rows'

const rows = [
  { code: 'MK10', name: 'ayu', n: 3 },
  { code: 'MK2', name: 'Budi', n: null },
  { code: '', name: 'Citra', n: 1 },
  { code: 'mk1', name: 'Ayu', n: 3 },
]
const codes = (r: typeof rows) => r.map((x) => x.name)

test('text in reading order: numbers inside text by value, case ignored, empty last both ways', () => {
  expect(codes(sortRows(rows, (r) => r.code, 'asc'))).toEqual(['Ayu', 'Budi', 'ayu', 'Citra'])
  expect(codes(sortRows(rows, (r) => r.code, 'desc'))).toEqual(['ayu', 'Budi', 'Ayu', 'Citra'])
})

test('numbers by value; ties keep the order they came in', () => {
  expect(codes(sortRows(rows, (r) => r.n, 'asc'))).toEqual(['Citra', 'ayu', 'Ayu', 'Budi'])
  expect(codes(sortRows(rows, (r) => r.n, 'desc'))).toEqual(['ayu', 'Ayu', 'Citra', 'Budi'])
  expect(codes(sortRows(rows, (r) => r.name, 'asc'))).toEqual(['ayu', 'Ayu', 'Budi', 'Citra'])
})
