import { expect, test } from 'vitest'
import { rowSaver } from './row-saves'

const deferred = () => {
  let resolve!: () => void
  const promise = new Promise<void>((r) => { resolve = r })
  return { promise, resolve }
}
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))

// A fake API that refuses a save whose before differs from the row's list (STALE_CLASS), like the real PUT
function fakeApi(start: string[], gate?: Promise<void>) {
  const state = { list: start, calls: [] as { userIds: string[]; before: string[] }[], errors: [] as unknown[], idle: [] as string[] }
  const put = async (_id: string, userIds: string[], before: string[]) => {
    state.calls.push({ userIds, before })
    if (state.calls.length === 1 && gate) await gate
    if (!same(before, state.list)) throw new Error('STALE_CLASS')
    state.list = userIds
    return userIds
  }
  return { state, put }
}

test('two quick picks on one row: the second sends the list after the first as before', async () => {
  const first = deferred()
  const { state, put } = fakeApi(['x'], first.promise)
  const save = rowSaver({ put, onError: (e) => state.errors.push(e), settled: async () => {}, idle: (id) => state.idle.push(id) })
  const one = save('o', ['x', 'y'], ['x'])
  await Promise.resolve()
  // The second pick lands while the first PUT is on its way; the row's server list is still the old one
  const two = save('o', ['x', 'y', 'z'], ['x'])
  first.resolve()
  await Promise.all([one, two])
  expect(state.calls).toEqual([{ userIds: ['x', 'y'], before: ['x'] }, { userIds: ['x', 'y', 'z'], before: ['x', 'y'] }])
  expect(state.errors).toEqual([])
  expect(state.list).toEqual(['x', 'y', 'z'])
  expect(state.idle).toEqual(['o'])
})

test('a pick after the first PUT answered but before the refetch came back still builds on the first save', async () => {
  const refetch = deferred()
  const { state, put } = fakeApi(['x'])
  let refetches = 0
  const save = rowSaver({ put, onError: (e) => state.errors.push(e), settled: () => (++refetches === 1 ? refetch.promise : Promise.resolve()), idle: (id) => state.idle.push(id) })
  const one = save('o', ['x', 'y'], ['x'])
  await new Promise((r) => setTimeout(r, 0))
  expect(state.calls).toHaveLength(1)
  const two = save('o', [], ['x'])
  refetch.resolve()
  await Promise.all([one, two])
  expect(state.calls[1]).toEqual({ userIds: [], before: ['x', 'y'] })
  expect(state.errors).toEqual([])
})

test('after a refusal the saves queued on it are refused too; once idle, the next pick builds on the server list', async () => {
  const first = deferred()
  const { state, put } = fakeApi(['x'], first.promise)
  const save = rowSaver({ put, onError: (e) => state.errors.push(e), settled: async () => {}, idle: (id) => state.idle.push(id) })
  const one = save('o', ['y'], ['w'])
  await Promise.resolve()
  const two = save('o', ['y', 'z'], ['w'])
  first.resolve()
  await Promise.all([one, two])
  expect(state.calls.map((c) => c.before)).toEqual([['w'], ['w']])
  expect(state.errors).toHaveLength(2)
  expect(state.list).toEqual(['x'])
  await save('o', ['x', 'q'], ['x'])
  expect(state.calls[2]).toEqual({ userIds: ['x', 'q'], before: ['x'] })
  expect(state.list).toEqual(['x', 'q'])
})
