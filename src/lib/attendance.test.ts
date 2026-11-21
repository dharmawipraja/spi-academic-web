import { expect, test } from 'vitest'
import { changedStatuses, countStatuses, fillAllHadir } from './attendance'

const students = [{ studentProfileId: 'a', status: 'hadir' as const }, { studentProfileId: 'b', status: null }, { studentProfileId: 'c', status: 'sakit' as const }]

test('countStatuses counts each status and the empty ones', () => {
  expect(countStatuses([{ status: 'hadir' }, { status: null }, { status: 'sakit' }, { status: 'hadir' }])).toEqual({ hadir: 2, izin: 0, sakit: 1, alpa: 0, empty: 1 })
})

test('fillAllHadir fills only the empty ones', () => {
  expect(fillAllHadir({ a: 'hadir', b: null, c: 'sakit' }, students)).toEqual({ a: 'hadir', b: 'hadir', c: 'sakit' })
})

test('changedStatuses lists only what differs from the saved list, null for one emptied', () => {
  const saved = { a: 'hadir', b: null, c: 'sakit' } as const
  expect(changedStatuses(saved, { a: 'hadir', b: 'izin', c: null })).toEqual([{ studentProfileId: 'b', status: 'izin' }, { studentProfileId: 'c', status: null }])
  expect(changedStatuses(saved, { ...saved })).toEqual([])
})
