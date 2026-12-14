import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { DosenPicker } from '@/features/semester-setup/dosen-picker'
import { useRooms } from '@/features/rooms/use-rooms'
import { ApiError, api, unwrap } from '@/lib/api/client'
import { todayWita } from '@/lib/format'
import { HAS_ABSENSI, canReset, fillState, formatHariTanggal, hasAbsensi, meetingDateError, meetingLabels, sameClassOverlap, weekdayOf } from '@/lib/meetings'
import type { Meeting } from '@/lib/meetings'
import { useClashClass, useMeetingsBetween, useTermOfferings } from './use-term-offerings'
import { JAM_KULIAH, clashLine, findClashes, pickerRooms, slotTimeError, weekError, jamRange } from '@/lib/schedule'
import type { ClashClass } from '@/lib/schedule'

const NO_ROOM = 'none'

export type MeetingOffering = { id: string; termId: string; courseId: string; title: string; cohort: { id: string; name: string } }

/** Ubah pertemuan: one meeting's date, time, room and dosen, or cancel it, without touching the weekly jadwal. */
// linkToOffering: from the Kalender, a link to the mata kuliah's own page
export function MeetingForm({ meeting, offering, usualRoom, linkToOffering, onClose }: { meeting: Meeting; offering: MeetingOffering; usualRoom?: string | null; linkToOffering?: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const rooms = useRooms(true)
  // A meeting keeps its room after the room is switched off; it can't be chosen for another meeting
  const roomList = pickerRooms(rooms.data?.items, meeting.room ? [{ roomId: meeting.room.id, room: meeting.room.name }] : [])
  const terms = useQuery({ queryKey: ['terms', 'all'], queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { pageSize: 100 } } })) })
  const term = terms.data?.items.find((t) => t.id === offering.termId)
  const [date, setDate] = useState(meeting.date)
  const [startsAt, setStartsAt] = useState(meeting.startsAt)
  const [endsAt, setEndsAt] = useState(meeting.endsAt)
  const [roomId, setRoomId] = useState(meeting.room?.id ?? '')
  const [lecturers, setLecturers] = useState(meeting.lecturers)
  const [reason, setReason] = useState('')
  const [asking, setAsking] = useState(false)

  const done = (message: string) => {
    qc.invalidateQueries({ queryKey: ['class-offerings'] })
    toast.success(message)
    onClose()
  }
  const path = { params: { path: { id: meeting.id } } }
  const save = useMutation({
    // before: the meeting as this form opened it, so a change saved since is refused (PERTEMUAN_BERUBAH, SAK-48)
    mutationFn: async () => unwrap(await api.PATCH('/api/class-meetings/{id}', { ...path, body: {
      date, startsAt, endsAt, roomId: roomId || null, lecturerIds: lecturers.map((l) => l.id),
      before: { date: meeting.date, startsAt: meeting.startsAt, endsAt: meeting.endsAt, roomId: meeting.room?.id ?? null, lecturerIds: meeting.lecturers.map((l) => l.id), cancelledReason: meeting.cancelledReason },
    } })),
    onSuccess: () => done('Pertemuan diubah'),
    onError: (e) => {
      toast.error(e.message)
      // The list reloads and the form closes, so staff open the meeting as it is now
      if (e instanceof ApiError && e.code === 'PERTEMUAN_BERUBAH') {
        void qc.invalidateQueries({ queryKey: ['class-offerings'] })
        onClose()
        return
      }
      // A room or dosen switched off meanwhile (ROOM_INACTIVE, NOT_A_LECTURER) drops out of the pickers
      void qc.invalidateQueries({ queryKey: ['rooms'] })
      void qc.invalidateQueries({ queryKey: ['lecturers'] })
    },
  })
  const cancel = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/class-meetings/{id}/cancel', { ...path, body: { reason: reason.trim() } })),
    onSuccess: () => done('Pertemuan dibatalkan'),
    onError: (e) => toast.error(e.message),
  })
  const restore = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/class-meetings/{id}/restore', path)),
    onSuccess: () => done('Pertemuan tidak jadi dibatalkan'),
    onError: (e) => toast.error(e.message),
  })
  const reset = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/class-meetings/{id}/reset', path)),
    onSuccess: () => done('Pertemuan kembali mengikuti jadwal mingguan'),
    onError: (e) => toast.error(e.message),
  })
  const remove = useMutation({
    mutationFn: async () => unwrap(await api.DELETE('/api/class-meetings/{id}', path)),
    onSuccess: () => done('Pertemuan dihapus'),
    onError: (e) => toast.error(e.message),
  })
  const pending = save.isPending || cancel.isPending || restore.isPending || reset.isPending || remove.isPending

  // Clashes on the chosen date with the term's other meetings: warned about, saving still works (the owner, 2026-11-20)
  const sameDay = useMeetingsBetween(offering.termId, date, date, /^\d{4}-\d{2}-\d{2}$/.test(date))
  const roomName = roomList.find((r) => r.id === roomId)?.name ?? null
  // The kelas programs of each meeting's class, so two classes of one mixed kelas that share no student are no kelas clash
  const termClasses = useTermOfferings(offering.termId)
  const toClash = useClashClass(offering.termId)
  const programsOf = (offeringId: string) => { const o = termClasses.data?.find((x) => x.id === offeringId); return o ? toClash(o).programs : undefined }
  const asClash = (id: string, offeringId: string, title: string, kelas: { id: string; name: string }, m: { date: string; startsAt: string; endsAt: string; room: { id: string; name: string } | null; lecturers: { id: string; name: string }[] }): ClashClass => ({
    id, title, kelas, lecturers: m.lecturers, programs: programsOf(offeringId), slots: [{ day: weekdayOf(m.date), startsAt: m.startsAt, endsAt: m.endsAt, roomId: m.room?.id ?? null, room: m.room?.name ?? null }],
  })
  const draft = asClash(meeting.id, offering.id, offering.title, offering.cohort, { date, startsAt, endsAt, room: roomId ? { id: roomId, name: roomName ?? '' } : null, lecturers })
  const others = (sameDay.data?.items ?? []).filter((m) => m.id !== meeting.id && m.date === date && !m.cancelledReason).map((m) => asClash(m.id, m.offering.id, `${m.offering.course.code} ${m.offering.course.name}`, m.offering.cohort, m))
  // Another meeting of this class at the same time is not a clash to warn about: the API refuses it, so it is an error here
  const overlap = sameClassOverlap(sameDay.data?.items ?? [], { id: meeting.id, offeringId: offering.id, date, startsAt, endsAt })
  const clashes = startsAt && endsAt && !slotTimeError({ startsAt, endsAt }) ? findClashes([draft, ...others]).filter((c) => (c.a.id === meeting.id || c.b.id === meeting.id) && c.a.id !== overlap?.id && c.b.id !== overlap?.id) : []

  // The day's hours are the weekly jadwal's (06.00 to 22.00)
  const timeError = startsAt && endsAt ? (slotTimeError({ startsAt, endsAt }) ?? weekError([{ day: 1, startsAt, endsAt }])) : 'Isi jam mulai dan selesai'
  const dateError = meetingDateError(meeting, date, term, todayWita())
  const held = hasAbsensi(meeting)
  const labels = meetingLabels(meeting, usualRoom)

  return (
    <Sheet open onOpenChange={(open) => !open && !pending && onClose()}>
      <SheetContent className="gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>
            {meeting.number ? `Pertemuan ${meeting.number}` : 'Pertemuan'} · {formatHariTanggal(meeting.date)}
          </SheetTitle>
          <SheetDescription>
            {linkToOffering ? (
              <Link to="/manajemen/jadwal/$id" params={{ id: offering.id }} className="underline underline-offset-4">
                {offering.title}
              </Link>
            ) : (
              offering.title
            )}{' '}
            · {offering.cohort.name}
            {labels.length > 0 && <span className="block">{labels.join(' · ')}</span>}
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 p-4">
          {/* Held and not cancelled (the API sends attendance only then): the Kalender's one-click way to the absensi */}
          {meeting.attendance && (
            <div className="flex items-center justify-between gap-2 rounded-md border p-3">
              <span className={`text-sm ${meeting.attendance.filled === 0 ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}`}>Absensi: {fillState(meeting)}</span>
              <Button variant="outline" size="sm" asChild>
                <Link to="/manajemen/pertemuan/$id" params={{ id: meeting.id }}>
                  Absensi
                </Link>
              </Button>
            </div>
          )}
          <p className="text-sm text-muted-foreground">Hanya pertemuan ini yang berubah; jadwal mingguan tetap.</p>
          <div className="flex flex-col gap-1">
            <Label htmlFor="meeting-date">Tanggal</Label>
            <Input id="meeting-date" type="date" value={date} min={term?.startsOn ?? undefined} max={term?.endsOn ?? undefined} aria-invalid={!!dateError} onChange={(e) => setDate(e.target.value)} />
            {date !== meeting.originalDate && <p className="text-xs text-muted-foreground">Jadwal asalnya {formatHariTanggal(meeting.originalDate)}</p>}
            {dateError && <p className="text-sm text-destructive">{dateError}</p>}
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="meeting-start">Jam</Label>
            <div className="flex flex-wrap gap-1">
              {JAM_KULIAH.map((b) => (
                <Button
                  key={b.startsAt}
                  type="button"
                  size="sm"
                  variant={b.startsAt === startsAt && b.endsAt === endsAt ? 'secondary' : 'outline'}
                  aria-pressed={b.startsAt === startsAt && b.endsAt === endsAt}
                  onClick={() => {
                    setStartsAt(b.startsAt)
                    setEndsAt(b.endsAt)
                  }}
                >
                  {jamRange(b.startsAt, b.endsAt)}
                </Button>
              ))}
            </div>
            {/* Atur jam sendiri: any time within the campus day */}
            <div className="flex items-center gap-2">
              <Input id="meeting-start" type="time" className="w-32" aria-label="Jam mulai" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
              <span>–</span>
              <Input type="time" className="w-32" aria-label="Jam selesai" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </div>
            {timeError && <p className="text-sm text-destructive">{timeError}</p>}
            {!timeError && overlap && (
              <p className="text-sm text-destructive">
                Bertumpuk dengan pertemuan lain kelas kuliah ini pada tanggal itu ({jamRange(overlap.startsAt, overlap.endsAt)}). Pilih jam lain.
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="meeting-room">Ruang</Label>
            <Select value={roomId || NO_ROOM} onValueChange={(v) => setRoomId(v === NO_ROOM ? '' : v)}>
              <SelectTrigger id="meeting-room" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_ROOM}>Tanpa ruang</SelectItem>
                {roomList.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}
                    {r.inactive && <span className="text-muted-foreground"> · sudah dinonaktifkan</span>}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <Label>Dosen</Label>
            <DosenPicker courseId={offering.courseId} label="Dosen pertemuan ini" value={lecturers} onChange={(_, next) => setLecturers(next)} />
          </div>
          {clashes.length > 0 && (
            <div className="rounded-md border border-amber-500/50 bg-amber-500/5 p-3 text-sm" role="status">
              <p className="font-medium">Bentrok pada {formatHariTanggal(date)} (tetap bisa disimpan):</p>
              <ul className="mt-1 list-disc pl-5">
                {clashes.map((c, i) => (
                  <li key={i}>{clashLine(c)}</li>
                ))}
              </ul>
            </div>
          )}
          <Button disabled={pending || !!timeError || !!dateError || !!overlap} onClick={() => save.mutate()}>
            Simpan
          </Button>

          <div className="flex flex-col gap-2 border-t pt-4">
            {meeting.cancelledReason ? (
              <>
                <p className="text-sm">Dibatalkan: {meeting.cancelledReason}</p>
                <Button variant="outline" disabled={pending} onClick={() => restore.mutate()}>
                  Batal dibatalkan
                </Button>
              </>
            ) : held ? (
              <p className="text-sm text-muted-foreground">{HAS_ABSENSI}</p>
            ) : (
              <>
                <Label htmlFor="meeting-reason">Batalkan pertemuan ini</Label>
                <div className="flex gap-2">
                  <Input id="meeting-reason" placeholder="Alasan, misalnya Nyepi" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
                  <Button variant="outline" disabled={pending || !reason.trim()} onClick={() => cancel.mutate()}>
                    Batalkan
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
        <SheetFooter className="flex-row flex-wrap border-t">
          {meeting.edited && !meeting.needsCheck && canReset(meeting, todayWita()) && (
            <Button variant="outline" className="mr-auto" disabled={pending} onClick={() => reset.mutate()}>
              Kembalikan ke jadwal
            </Button>
          )}
          {meeting.needsCheck && !held && (
            <Button variant="outline" className="mr-auto text-destructive" disabled={pending} onClick={() => setAsking(true)}>
              Hapus pertemuan
            </Button>
          )}
          <Button variant="outline" disabled={pending} onClick={onClose}>
            Tutup
          </Button>
        </SheetFooter>
      </SheetContent>
      {asking && (
        <ConfirmDialog
          title={`Hapus pertemuan ${formatHariTanggal(meeting.date)}?`}
          description="Pertemuan ini sudah tidak ada di jadwal mingguan atau di luar tanggal semester. Setelah dihapus, ia hilang dari daftar pertemuan."
          confirmLabel="Hapus"
          pending={remove.isPending}
          onConfirm={() => remove.mutate()}
          onClose={() => setAsking(false)}
        />
      )}
    </Sheet>
  )
}
