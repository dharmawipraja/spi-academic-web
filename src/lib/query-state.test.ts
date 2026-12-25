import { describe, expect, test } from 'vitest'
import { freshState, loadError } from './query-state'

const failed = new Error('Server sibuk')

describe('loadError: the error a page shows in place of its content', () => {
  test('a read that failed with nothing to show', () => {
    expect(loadError({ data: undefined, error: failed })).toBe(failed)
  })
  test('none when a later reload failed: the page stays, and what was typed in it', () => {
    expect(loadError({ data: { rows: [] }, error: failed })).toBeNull()
  })
  test('of several reads, the one that has nothing to show', () => {
    const other = new Error('Rencana gagal')
    expect(loadError({ data: [], error: failed }, { data: undefined, error: null }, { data: undefined, error: other })).toBe(other)
    expect(loadError({ data: [], error: failed }, { data: undefined, error: null })).toBeNull()
  })
})

// TanStack Query's isFetchedAfterMount turns true after a failed read too, so it can't say which of these it is
describe('freshState: a form that starts only from a read made since the page opened', () => {
  const opened = 1000
  test('waits while only an older copy is there', () => {
    expect(freshState({ dataUpdatedAt: 900, isError: false }, opened)).toBe('loading')
    expect(freshState({ dataUpdatedAt: 0, isError: false }, opened)).toBe('loading')
  })
  test('an older copy is not used when that read fails', () => {
    expect(freshState({ dataUpdatedAt: 900, isError: true }, opened)).toBe('failed')
  })
  test('once read it stays ready, also when a later reload fails', () => {
    expect(freshState({ dataUpdatedAt: 1200, isError: false }, opened)).toBe('ready')
    expect(freshState({ dataUpdatedAt: 1200, isError: true }, opened)).toBe('ready')
  })
})
