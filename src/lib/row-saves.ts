// Pilih dosen's saves, per row: they run one after another and each sends the row's latest pick, so an older PUT never
// lands last. before is the row's list each save builds on: the server's when the row's queue starts, then what the last
// save sent. After a refusal it stays behind, so the saves queued on top of it are refused too and never overwrite
// someone else's change. `settled` (the refetch) is awaited before the row can go idle, so a pick right after a save
// never takes the row's not-yet-refreshed server list as its before.
export function rowSaver(o: {
  put: (id: string, userIds: string[], before: string[]) => Promise<unknown>
  onError: (e: unknown) => void
  settled: () => Promise<unknown>
  // Every save of the row has settled, failed or not
  idle: (id: string) => void
}) {
  const inflight: Record<string, number> = {}
  const queue: Record<string, Promise<void>> = {}
  const latest: Record<string, string[]> = {}
  const base: Record<string, string[]> = {}
  return (id: string, userIds: string[], server: string[]): Promise<void> => {
    if (!inflight[id]) base[id] = server
    inflight[id] = (inflight[id] ?? 0) + 1
    latest[id] = userIds
    return (queue[id] = (queue[id] ?? Promise.resolve()).then(async () => {
      try {
        const sent = latest[id]
        await o.put(id, sent, base[id])
        base[id] = sent
      } catch (e) {
        o.onError(e)
      } finally {
        await o.settled()
        if (--inflight[id] === 0) o.idle(id)
      }
    }))
  }
}
