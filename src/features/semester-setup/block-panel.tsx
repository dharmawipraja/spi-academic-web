import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useRooms } from '@/features/rooms/use-rooms'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import {
  DAY_LABELS,
  JAM_KULIAH,
  blocksOverlapped,
  cellKey,
  clashLine,
  findClashes,
  gridCells,
  isBlockSlot,
  jamBlock,
  jamRange,
  pickerRooms,
  lamaOptions,
  minutes,
  openedSlots,
  slotClashes,
  slotFor,
  slotTimeError,
  slotsWith,
  weekError,
} from '@/lib/schedule'
import type { ClashClass } from '@/lib/schedule'

type Offering = components['schemas']['ClassOffering']
// The box clicked: a day and block, and the slot already there (class id and its row index) when it is filled.
// block is null for a slot listed under the grid.
export type PanelTarget = { day: number; block: number | null; offeringId?: string; index?: number }

const MAX_SLOTS = 14
const NO_ROOM = 'none'

// toClash: the page's useClashClass, so the panel's warnings match the grid's
export function BlockPanel({ target, kelasClasses, live, toClash, onClose }: { target: PanelTarget; kelasClasses: Offering[]; live: Offering[]; toClash: (o: Offering) => ClashClass; onClose: () => void }) {
  const qc = useQueryClient()
  const rooms = useRooms(true)
  const { day } = target
  // Each class's slots as the panel opened: a refetch meanwhile (window focus) must not shift target.index or before,
  // so a change someone saved since is refused (STALE_CLASS) instead of overwritten
  const [opened] = useState(() => new Map(live.map((o) => [o.id, o.slots])))
  const own = (o: Offering) => openedSlots(opened, o)
  const editing = live.find((o) => o.id === target.offeringId)
  const old = editing && target.index !== undefined ? own(editing)[target.index] : undefined
  // A 2-block slot opens at its own first block, whichever of its two boxes was clicked; a slot at its own times
  // opens in Atur jam sendiri, with the clicked box to fall back to
  const block = old && old.day <= 6 && isBlockSlot(old) ? (blocksOverlapped(old)[0] ?? null) : target.block
  const unscheduled = kelasClasses.filter((o) => o.slots.length === 0)

  const [offeringId, setOfferingId] = useState(editing?.id ?? unscheduled[0]?.id ?? '')
  const [roomId, setRoomId] = useState(old?.roomId ?? '')
  const [lama, setLama] = useState<1 | 2>(old && isBlockSlot(old) ? (blocksOverlapped(old).length as 1 | 2) : 1)
  const [custom, setCustom] = useState(block === null || (!!old && !isBlockSlot(old)))
  const [startsAt, setStartsAt] = useState(old?.startsAt ?? jamBlock(target.block ?? 0).startsAt)
  const [endsAt, setEndsAt] = useState(old?.endsAt ?? jamBlock(target.block ?? 0).endsAt)

  // The next block is free when no class of this kelas is there, not counting the slot being changed
  const { cells } = gridCells(kelasClasses)
  const isSelf = (o: { id: string }, i: number) => o.id === editing?.id && i === target.index
  const nextFree = block !== null && block < JAM_KULIAH.length - 1 && !(cells.get(cellKey(day, block + 1)) ?? []).some((p) => !isSelf(p.item, p.index))
  // A slot already 2 blocks long keeps that option even when a clash now sits in its second block, so it never shrinks
  const wasTwo = !!old && isBlockSlot(old) && blocksOverlapped(old).length === 2
  const lamaOpts = block !== null ? lamaOptions(block, nextFree || wasTwo) : []
  const lamaNow = lamaOpts.includes(lama) ? lama : 1
  const time = custom || block === null ? { startsAt, endsAt } : slotFor(day, block, lamaNow)

  const cls = live.find((o) => o.id === offeringId)
  const next = { day, startsAt: time.startsAt, endsAt: time.endsAt, roomId: roomId || null }
  const slots = cls ? slotsWith(own(cls), editing ? (target.index ?? null) : null, next) : []
  const timeError = custom ? (!startsAt || !endsAt ? 'Isi jam mulai dan jam selesai' : slotTimeError(time)) : null
  const error = timeError ?? (cls && !editing && own(cls).length >= MAX_SLOTS ? `Paling banyak ${MAX_SLOTS} jadwal per kelas kuliah.` : weekError(slots))

  const overlaps = (s: { day: number; startsAt: string; endsAt: string }) => s.day === day && s.startsAt < time.endsAt && time.startsAt < s.endsAt
  const busy = new Set(live.flatMap((o) => o.slots.filter((s, i) => !isSelf(o, i) && s.roomId && overlaps(s)).map((s) => s.roomId)))
  // A room switched off stays offered to the class that already has it in its jadwal
  const roomList = pickerRooms(rooms.data?.items, cls ? own(cls) : []).sort((a, b) => Number(busy.has(a.id)) - Number(busy.has(b.id)))
  const roomName = (id: string | null) => roomList.find((r) => r.id === id)?.name ?? null

  // This class with its new list against every other live class of the term; warned about, never blocking
  const clashes =
    cls && !timeError
      ? slotClashes(
          findClashes([toClash({ ...cls, slots: slots.map((s) => ({ ...s, room: roomName(s.roomId) })) }), ...live.filter((o) => o.id !== cls.id).map(toClash)]),
          cls.id,
          next,
        )
      : []

  const save = useMutation({
    // before: the class's jadwal as the panel opened, so a change someone saved since is refused (STALE_CLASS)
    mutationFn: async (v: { slots: typeof slots; done: string }) =>
      unwrap(await api.PUT('/api/class-offerings/{id}/slots', { params: { path: { id: cls!.id } }, body: { slots: v.slots, before: own(cls!) } })),
    // Waits for the fresh list, so the next box opened never builds on this class's old slots (a PUT replaces them all)
    onSuccess: async (_d, v) => {
      await qc.invalidateQueries({ queryKey: ['class-offerings'] })
      toast.success(v.done)
      onClose()
    },
    // A stale panel closes once the fresh list is in: its box may now hold another slot
    onError: async (e) => {
      toast.error(e.message)
      // A room switched off meanwhile (ROOM_INACTIVE) drops out of the picker
      void qc.invalidateQueries({ queryKey: ['rooms'] })
      if (e instanceof ApiError && e.code === 'STALE_CLASS') {
        await qc.invalidateQueries({ queryKey: ['class-offerings'] })
        onClose()
      }
    },
  })

  const title = old ?? jamBlock(target.block ?? 0)
  // Not closable mid-save: a panel reopened before the fresh list lands would build on stale slots
  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {DAY_LABELS[day]}, {jamRange(title.startsAt, title.endsAt)}
          </DialogTitle>
          <DialogDescription>{editing ? 'Ubah ruang atau jamnya, atau hapus dari jadwal.' : 'Pilih kelas kuliah dan ruangnya.'}</DialogDescription>
        </DialogHeader>

        <Field>
          <FieldLabel htmlFor="panel-mk">Kelas kuliah</FieldLabel>
          <Select value={offeringId} onValueChange={setOfferingId} disabled={!!editing}>
            <SelectTrigger id="panel-mk" className="w-full">
              <SelectValue placeholder="Pilih kelas kuliah" />
            </SelectTrigger>
            <SelectContent>
              {[...unscheduled, ...kelasClasses.filter((o) => o.slots.length > 0)].map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.course.code} {o.course.name}
                  {o.slots.length > 0 && o.id !== editing?.id && <span className="text-muted-foreground"> · sudah ada jadwal</span>}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel htmlFor="panel-ruang">Ruang</FieldLabel>
          <Select value={roomId || NO_ROOM} onValueChange={(v) => setRoomId(v === NO_ROOM ? '' : v)}>
            <SelectTrigger id="panel-ruang" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_ROOM}>Tanpa ruang</SelectItem>
              {roomList.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name}
                  {r.inactive && <span className="text-muted-foreground"> · sudah dinonaktifkan</span>}
                  {busy.has(r.id) && <span className="text-muted-foreground"> · sudah dipakai di jam ini</span>}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        {custom ? (
          <div className="flex flex-wrap items-end gap-2">
            <Field className="w-32">
              <FieldLabel htmlFor="panel-mulai">Jam mulai</FieldLabel>
              <Input id="panel-mulai" type="time" aria-invalid={!!timeError} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            </Field>
            <Field className="w-32">
              <FieldLabel htmlFor="panel-selesai">Jam selesai</FieldLabel>
              <Input id="panel-selesai" type="time" aria-invalid={!!timeError} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </Field>
            {block !== null && (
              <Button variant="link" className="px-0" onClick={() => setCustom(false)}>
                Pakai jam kuliah
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            <Field className="flex-1">
              <FieldLabel htmlFor="panel-lama">Lama</FieldLabel>
              <Select value={String(lamaNow)} onValueChange={(v) => setLama(Number(v) as 1 | 2)}>
                <SelectTrigger id="panel-lama" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {lamaOpts.map((l) => {
                    const s = slotFor(day, block!, l)
                    return (
                      <SelectItem key={l} value={String(l)}>
                        {(minutes(s.endsAt) - minutes(s.startsAt)) / 60} jam ({jamRange(s.startsAt, s.endsAt)})
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </Field>
            <Button
              variant="link"
              className="px-0"
              onClick={() => {
                setStartsAt(time.startsAt)
                setEndsAt(time.endsAt)
                setCustom(true)
              }}
            >
              Atur jam sendiri
            </Button>
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
        {cls && !timeError && (
          <div role="status" className="text-sm">
            {clashes.length === 0 ? (
              <p className="text-green-700 dark:text-green-400">✓ Ruang dan dosen kosong di jam ini</p>
            ) : (
              <ul className="flex flex-col gap-1 text-orange-800 dark:text-orange-300">
                {clashes.map((c, i) => (
                  <li key={i}>⚠ {clashLine(c)}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <DialogFooter className="sm:justify-between">
          {editing && target.index !== undefined ? (
            <Button
              variant="outline"
              className="text-destructive"
              disabled={save.isPending}
              onClick={() => save.mutate({ slots: slotsWith(own(editing), target.index!, null), done: 'Dihapus dari jadwal' })}
            >
              Hapus dari jadwal
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" disabled={save.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button disabled={!cls || !!error || save.isPending} onClick={() => save.mutate({ slots, done: 'Jadwal disimpan' })}>
              Simpan
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
