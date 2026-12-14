import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, ApiError, unwrap } from '@/lib/api/client'
import { UnsavedChangesGuard } from '@/components/unsaved-changes'
import type { components } from '@/lib/api/schema'
import { DAY_LABELS, clashLine, findClashes, pickerRooms, slotTimeError, weekError } from '@/lib/schedule'
import { useRooms } from '@/features/rooms/use-rooms'
import { useClashClass, useTermOfferings } from './use-term-offerings'

// roomId '' = no room yet
type Row = { day: number; startsAt: string; endsAt: string; roomId: string }
const NO_ROOM = 'none'

const MAX_SLOTS = 14
type Slots = components['schemas']['ClassOfferingDetail']['slots']
const toRows = (slots: Slots): Row[] => slots.map((s) => ({ day: s.day, startsAt: s.startsAt, endsAt: s.endsAt, roomId: s.roomId ?? '' }))

export function SlotsEditor({ offering }: { offering: components['schemas']['ClassOfferingDetail'] }) {
  const qc = useQueryClient()
  const offeringId = offering.id
  const rooms = useRooms(true)
  const roomList = pickerRooms(rooms.data?.items, offering.slots)
  const term = useTermOfferings(offering.term.id)
  const toClash = useClashClass(offering.term.id)
  // base: the server's jadwal this draft started from, sent as `before` (STALE_CLASS when it changed since)
  const [base, setBase] = useState<Slots>(offering.slots)
  const [saved, setSaved] = useState<Row[]>(() => toRows(offering.slots))
  const [rows, setRows] = useState<Row[]>(saved)
  // After STALE_CLASS the draft gives way to the jadwal saved meanwhile
  const [stale, setStale] = useState(false)
  const dirty = JSON.stringify(rows) !== JSON.stringify(saved)
  // A refetch brings a jadwal saved elsewhere (or this editor's own save): it replaces the editor only while nothing is
  // typed or after a refusal, so a background refetch never wipes a draft
  if (JSON.stringify(offering.slots) !== JSON.stringify(base) && (!dirty || stale)) {
    setBase(offering.slots)
    setSaved(toRows(offering.slots))
    setRows(toRows(offering.slots))
    setStale(false)
  }
  const patch = (i: number, p: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)))

  const save = useMutation({
    mutationFn: async (sent: Row[]) =>
      unwrap(
        await api.PUT('/api/class-offerings/{id}/slots', {
          params: { path: { id: offeringId } },
          // before: the jadwal this editor opened with, so a change someone saved since is refused (STALE_CLASS)
          body: { slots: sent.map((r) => ({ ...r, roomId: r.roomId || null })), before: base },
        }),
      ),
    // Only what was sent counts as saved; the boxes stay locked until the refetch lands and becomes the new base
    onSuccess: (_, sent) => {
      setSaved(sent)
      toast.success('Jadwal disimpan')
      return qc.invalidateQueries({ queryKey: ['class-offerings'] })
    },
    // A refusal reloads the class: on STALE_CLASS the editor opens again with the jadwal saved meanwhile; a room switched
    // off meanwhile (ROOM_INACTIVE) drops out of the picker
    onError: (e) => {
      toast.error(e.message)
      if (e instanceof ApiError && e.code === 'STALE_CLASS') setStale(true)
      void qc.invalidateQueries({ queryKey: ['class-offerings'] })
      void qc.invalidateQueries({ queryKey: ['rooms'] })
    },
  })
  const busy = save.isPending
  const week = weekError(rows)
  const invalid = rows.some((r) => !r.startsAt || !r.endsAt || slotTimeError(r)) || !!week
  // This draft against the term's other classes: a clash is warned about, and saving still works (the owner, 2026-11-20)
  const roomName = (id: string) => roomList.find((r) => r.id === id)?.name ?? null
  const draft = toClash({ ...offering, slots: rows.filter((r) => r.startsAt && r.endsAt).map((r) => ({ ...r, roomId: r.roomId || null, room: r.roomId ? roomName(r.roomId) : null })) })
  const others = (term.data ?? []).filter((o) => o.id !== offeringId && !o.cancelled).map(toClash)
  const clashes = findClashes([draft, ...others]).filter((c) => c.a.id === offeringId || c.b.id === offeringId)

  return (
    <section className="flex flex-col gap-2">
      <UnsavedChangesGuard when={dirty} saving={save.isPending} />
      <h2 className="font-medium">
        Jadwal{dirty && <span className="ml-2 text-sm font-normal text-amber-700 dark:text-amber-400">Belum disimpan</span>}
      </h2>
      {rows.length === 0 && <span className="text-sm text-muted-foreground">Belum ada jadwal.</span>}
      {rows.map((r, i) => {
        const error = slotTimeError(r)
        return (
          <div key={i} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Select disabled={busy} value={String(r.day)} onValueChange={(v) => patch(i, { day: Number(v) })}>
                <SelectTrigger className="w-32" aria-label={`Hari jadwal ${i + 1}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(DAY_LABELS).map(([d, label]) => (
                    <SelectItem key={d} value={d}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="time" className="w-32" aria-label={`Jam mulai jadwal ${i + 1}`} disabled={busy} aria-invalid={!!error} value={r.startsAt} onChange={(e) => patch(i, { startsAt: e.target.value })} />
              <Input type="time" className="w-32" aria-label={`Jam selesai jadwal ${i + 1}`} disabled={busy} aria-invalid={!!error} value={r.endsAt} onChange={(e) => patch(i, { endsAt: e.target.value })} />
              <Select disabled={busy} value={r.roomId || NO_ROOM} onValueChange={(v) => patch(i, { roomId: v === NO_ROOM ? '' : v })}>
                <SelectTrigger className="w-48" aria-label={`Ruang jadwal ${i + 1}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_ROOM}>Tanpa ruang</SelectItem>
                  {roomList.map((room) => (
                    <SelectItem key={room.id} value={room.id}>
                      {room.name}
                      {room.inactive && <span className="text-muted-foreground"> · sudah dinonaktifkan</span>}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" disabled={busy} aria-label={`Hapus jadwal ${i + 1}${r.startsAt ? ` (${DAY_LABELS[r.day]} ${r.startsAt})` : ''}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                Hapus
              </Button>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        )
      })}
      {week && <p className="text-sm text-destructive">{week}</p>}
      {rooms.data?.items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Belum ada ruang untuk dipilih. Tambahkan di halaman{' '}
          <Link to="/manajemen/ruang" className="underline underline-offset-4">
            Ruang
          </Link>
          .
        </p>
      )}
      {clashes.length > 0 && (
        <div className="rounded-md border border-amber-500/50 bg-amber-500/5 p-3 text-sm" role="status">
          <p className="font-medium">Jadwal ini bentrok (tetap bisa disimpan):</p>
          <ul className="mt-1 list-disc pl-5">
            {clashes.map((c, i) => (
              <li key={i}>{clashLine(c)}</li>
            ))}
          </ul>
        </div>
      )}
      {rows.length >= MAX_SLOTS && <p className="text-sm text-muted-foreground">Paling banyak {MAX_SLOTS} jadwal per kelas kuliah.</p>}
      <div className="flex gap-2">
        <Button variant="outline" disabled={busy || rows.length >= MAX_SLOTS} onClick={() => setRows([...rows, { day: 1, startsAt: '', endsAt: '', roomId: '' }])}>
          Tambah jadwal
        </Button>
        <Button disabled={!dirty || invalid || busy} onClick={() => save.mutate(rows)}>
          Simpan
        </Button>
      </div>
    </section>
  )
}
