// The saves of a class's dosen (use-save-lecturers.ts), a row per class: they run one after another and each sends the
// row's latest pick, so an older PUT never lands last. before is the row's list each save builds on: the server's when the
// row's queue starts, then what the last save sent. After a refusal it stays behind, so the saves queued on top of it are
// refused too and never overwrite someone else's change. `settled` (the refetch) is awaited before the row can go idle, so
// a pick right after a save never takes the row's not-yet-refreshed server list as its before.
export function rowSaver(o: {
  put: (id: string, userIds: string[], before: string[]) => Promise<unknown>
  onError: (e: unknown) => void
  settled: () => Promise<unknown>
  // Every save of the row has settled, failed or not
  idle: (id: string) => void
}) {
  const rows = new Map<string, { inflight: number; latest: string[]; base: string[]; queue: Promise<void> }>()
  return (id: string, userIds: string[], server: string[]): Promise<void> => {
    let row = rows.get(id)
    if (!row) rows.set(id, (row = { inflight: 0, latest: userIds, base: server, queue: Promise.resolve() }))
    if (!row.inflight) row.base = server
    row.inflight++
    row.latest = userIds
    const r = row
    return (r.queue = r.queue.then(async () => {
      try {
        const sent = r.latest
        await o.put(id, sent, r.base)
        r.base = sent
      } catch (e) {
        o.onError(e)
      } finally {
        await o.settled()
        if (--r.inflight === 0) o.idle(id)
      }
    }))
  }
}
