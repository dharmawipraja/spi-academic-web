import { expect, test } from 'vitest'
import { z } from 'zod'
import { facetParam, listSearchShape, nextSearch, outsideSearch, showing, sortChange, sortParam } from './list-search'

const prev = { q: 'ayu', page: 3, status: ['training'], sort: 'name', dir: 'desc' as const }

test('a change goes back to page 1 and drops what is empty; paging keeps everything else', () => {
  expect(nextSearch(prev, { status: [] }, 'nim')).toEqual({ q: 'ayu', sort: 'name', dir: 'desc' })
  expect(nextSearch(prev, { q: '' }, 'nim')).toEqual({ status: ['training'], sort: 'name', dir: 'desc' })
  expect(nextSearch(prev, { page: 4 }, 'nim')).toEqual({ ...prev, page: 4 })
})

test('defaults stay out of the URL', () => {
  expect(nextSearch({}, { sort: 'nim', dir: 'asc', page: 1 }, 'nim')).toEqual({})
  expect(nextSearch({}, { sort: 'nim', dir: 'desc' }, 'nim')).toEqual({ dir: 'desc' })
})

test('sorting the same column again flips it; another column starts ascending', () => {
  expect(sortChange({}, 'nim', 'nim')).toEqual({ sort: 'nim', dir: 'desc' })
  expect(sortChange({ sort: 'nim', dir: 'desc' }, 'nim', 'nim')).toEqual({ sort: 'nim', dir: 'asc' })
  expect(sortChange({ sort: 'name', dir: 'desc' }, 'nim', 'nim')).toEqual({ sort: 'nim', dir: 'asc' })
})

test('a hand-edited or stale link loses only the values the page cannot read', () => {
  const schema = z.object({ ...listSearchShape, sort: sortParam(['nim', 'name']), status: facetParam(z.enum(['a', 'b'])) })
  expect(schema.parse({ q: 'x', page: -2, dir: 'up', sort: 'evil', status: ['a', 'zzz'] })).toEqual({ q: 'x' })
  expect(schema.parse({ page: 2, dir: 'desc', sort: 'name', status: ['b'] })).toEqual({ page: 2, dir: 'desc', sort: 'name', status: ['b'] })
  expect(schema.parse({})).toEqual({})
})

test('the pager says which rows are shown, and of what', () => {
  expect(showing(1, 50, 141, 'data program')).toBe('Menampilkan 1–50 dari 141 data program')
  expect(showing(3, 50, 141, 'data program')).toBe('Menampilkan 101–141 dari 141 data program')
  expect(showing(1, 50, 0, 'data program')).toBe('0 data program')
})

// SAK-29: the sidebar link (or Back) changes the URL's search without the box; the box follows it, so it and Unduh Excel
// always match the table. The hook's own writes are not from outside, so typing during the 300 ms wait is never undone.
test('outsideSearch: a URL search the box did not send replaces the box text; its own is left alone', () => {
  // Searched "ayu", then the sidebar link reset the list
  expect(outsideSearch(undefined, 'ayu')).toBe('')
  // Back to a link with another search
  expect(outsideSearch('budi', 'ayu')).toBe('budi')
  // The box's own search arriving in the URL, while more is typed: nothing changes
  expect(outsideSearch('ayu', 'ayu')).toBeNull()
  expect(outsideSearch(undefined, '')).toBeNull()
})
