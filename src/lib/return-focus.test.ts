import { expect, test } from 'vitest'
import { returnTarget } from './return-focus'

const alive = (x: string) => !x.startsWith('gone')
const within = (row: string) => `${row}>button`

test('focus goes back to the opener while it is on the page', () => {
  expect(returnTarget({ el: 'menu-button', neighbour: 'row2' }, alive, within)).toBe('menu-button')
})

test('when the opener left with its row, focus goes to the next row', () => {
  expect(returnTarget({ el: 'gone-button', neighbour: 'row2' }, alive, within)).toBe('row2>button')
  expect(returnTarget({ el: null, neighbour: 'row2' }, alive, within)).toBe('row2>button')
})

test('with no opener and no next row, focus goes to the fallback when there is one', () => {
  expect(returnTarget({ el: 'gone-button', neighbour: null }, alive, within, () => 'search')).toBe('search')
  expect(returnTarget({ el: 'gone-button', neighbour: 'gone-row' }, alive, within, () => null)).toBeNull()
  // an opener still on the page wins over the fallback
  expect(returnTarget({ el: 'menu-button', neighbour: null }, alive, within, () => 'search')).toBe('menu-button')
})

test('with nothing to return to, Radix keeps its own behaviour', () => {
  expect(returnTarget({ el: 'gone-button', neighbour: 'gone-row' }, alive, within)).toBeNull()
  expect(returnTarget({ el: null, neighbour: null }, alive, within)).toBeNull()
})
