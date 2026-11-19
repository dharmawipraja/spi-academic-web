import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { expect, test } from 'vitest'
import { refreshStudentViews } from './student-views'

const seeded = (keys: unknown[][]) => {
  const qc = new QueryClient()
  for (const k of keys) qc.setQueryData(k, 'old')
  return qc
}
const stale = (qc: QueryClient, k: unknown[]) => qc.getQueryState(k)?.isInvalidated

test('every view that shows student data goes stale; other views keep theirs', async () => {
  const studentViews = [
    ['students', { page: 1 }],
    ['students', 'id-1'],
    ['students', 'id-1', 'history'],
    ['students', 'dashboard'],
    ['graduation', 'rounds'],
    ['graduation', 'candidates', 'open'],
    ['supervised-students'],
    ['lecturers', 'active'],
    ['class-offerings', 'plan', 'term-1'],
  ]
  const others = [['users', {}], ['audit-logs', {}], ['cohorts', {}], ['me']]
  const qc = seeded([...studentViews, ...others])
  await refreshStudentViews(qc)
  for (const k of studentViews) expect(stale(qc, k), JSON.stringify(k)).toBe(true)
  for (const k of others) expect(stale(qc, k), JSON.stringify(k)).toBe(false)
})

test('the attendance sheet is left alone, so a refetch never resets the ticks', async () => {
  const qc = seeded([['graduation', 'attendance', 'round-1'], ['graduation', 'rounds']])
  await refreshStudentViews(qc)
  expect(stale(qc, ['graduation', 'attendance', 'round-1'])).toBe(false)
  expect(stale(qc, ['graduation', 'rounds'])).toBe(true)
})

test('an entry the change deleted is dropped, not refetched; the other entries go stale', async () => {
  const qc = seeded([['students', 'gone'], ['students', 'gone', 'history'], ['students', 'kept']])
  await refreshStudentViews(qc, 'gone')
  expect(qc.getQueryState(['students', 'gone'])).toBeUndefined()
  expect(qc.getQueryState(['students', 'gone', 'history'])).toBeUndefined()
  expect(stale(qc, ['students', 'kept'])).toBe(true)
})

test('resolves once the views on screen have refetched, so a mutation can stay pending until then', async () => {
  const qc = new QueryClient()
  let fetched = 0
  const observer = new QueryObserver(qc, { queryKey: ['students', 'id-1'], queryFn: async () => ++fetched })
  const off = observer.subscribe(() => {})
  await qc.fetchQuery({ queryKey: ['students', 'id-1'], queryFn: async () => ++fetched })
  const before = fetched
  await refreshStudentViews(qc)
  expect(fetched).toBe(before + 1)
  expect(qc.getQueryData(['students', 'id-1'])).toBe(fetched)
  off()
})
