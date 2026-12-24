import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ReasonDialog } from '@/features/graduation/reason-dialog'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { HAS_ABSENSI, fillState, formatHariTanggal, hasAbsensi, meetingLabels, newMeeting, usualRoomOf } from '@/lib/meetings'
import type { Meeting } from '@/lib/meetings'
import { jamRange } from '@/lib/schedule'
import { DeleteMeetingDialog } from './delete-meeting-dialog'
import { MeetingForm } from './meeting-form'

type Offering = components['schemas']['ClassOfferingDetail']

/** Pertemuan: every meeting of the mata kuliah, built from its weekly jadwal; Ubah changes, cancels or deletes one date only, and Tambah adds one. */
export function MeetingsList({ offering, locked }: { offering: Offering; locked: boolean }) {
  // Under ['class-offerings'], so saving the weekly jadwal or the dosen refreshes it too
  const { data, isLoading, isError } = useQuery({
    queryKey: ['class-offerings', offering.id, 'meetings'],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/{id}/meetings', { params: { path: { id: offering.id } } })),
  })
  const qc = useQueryClient()
  const [open, setOpen] = useState<{ kind: 'edit' | 'cancel' | 'delete'; meeting: Meeting } | null>(null)
  const close = () => setOpen(null)
  const done = (message: string) => {
    void qc.invalidateQueries({ queryKey: ['class-offerings'] })
    toast.success(message)
    close()
  }
  const cancel = useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => unwrap(await api.POST('/api/class-meetings/{id}/cancel', { params: { path: { id } }, body: { reason } })),
    onSuccess: () => done('Pertemuan dibatalkan'),
    onError: (e) => toast.error(e.message),
  })
  const restore = useMutation({
    mutationFn: async (id: string) => unwrap(await api.POST('/api/class-meetings/{id}/restore', { params: { path: { id } } })),
    onSuccess: () => done('Pertemuan tidak jadi dibatalkan'),
    onError: (e) => toast.error(e.message),
  })
  const items = data?.items ?? []
  const toCheck = items.filter((m) => m.needsCheck).length

  return (
    <section id="pertemuan" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-medium">Pertemuan{items.length > 0 && <span className="ml-2 text-sm font-normal text-muted-foreground">{items.filter((m) => m.number).length} pertemuan</span>}</h2>
        {!locked && (
          <Button variant="outline" size="sm" onClick={() => setOpen({ kind: 'edit', meeting: newMeeting(offering) })}>
            Tambah pertemuan
          </Button>
        )}
      </div>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Memuat...</p>
      ) : !data && isError ? (
        <p className="text-sm text-destructive">Gagal memuat pertemuan.</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Pertemuan muncul setelah jadwal mingguan dan tanggal semester diisi.</p>
      ) : (
        <>
          {toCheck > 0 && (
            <p className="rounded-md border border-amber-500/50 bg-amber-500/5 p-3 text-sm" role="status">
              {toCheck} pertemuan perlu dicek: harinya sudah tidak ada di jadwal mingguan atau tanggalnya di luar semester. Ubah atau hapus.
            </p>
          )}
          <ul className="divide-y rounded-md border">
            {items.map((m) => {
              const labels = meetingLabels(m, usualRoomOf(m, offering.slots))
              return (
                <li key={m.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1 p-3 text-sm ${m.cancelledReason ? 'text-muted-foreground' : ''}`}>
                  <span className="w-24 font-medium">{m.number ? `Pertemuan ${m.number}` : 'Batal'}</span>
                  <span className={`w-28 ${m.cancelledReason ? 'line-through' : ''}`}>{formatHariTanggal(m.date)}</span>
                  <span className="w-24">
                    {jamRange(m.startsAt, m.endsAt)}
                  </span>
                  <span className="w-32 truncate">{m.room?.name ?? 'Tanpa ruang'}</span>
                  <span className="min-w-32 flex-1 truncate">{m.lecturers.map((l) => l.name).join(', ') || 'Belum ada dosen'}</span>
                  {labels.length > 0 && (
                    <span className="flex flex-wrap gap-1">
                      {labels.map((l) => (
                        <Badge key={l} variant={l === 'Perlu dicek' ? 'destructive' : 'secondary'}>
                          {l}
                        </Badge>
                      ))}
                    </span>
                  )}
                  {m.attendance && (
                    <span className={`w-24 text-xs ${m.attendance.filled === 0 ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}`}>{fillState(m)}</span>
                  )}
                  {m.attendance && (
                    <Button variant="outline" size="sm" asChild>
                      <Link to="/manajemen/pertemuan/$id" params={{ id: m.id }} aria-label={`Absensi pertemuan ${formatHariTanggal(m.date)}`}>
                        Absensi
                      </Link>
                    </Button>
                  )}
                  {!locked && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="sm" aria-label={`Ubah pertemuan ${formatHariTanggal(m.date)}`}>
                          Ubah <ChevronDown />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-64">
                        <DropdownMenuItem onSelect={() => setOpen({ kind: 'edit', meeting: m })}>Ubah pertemuan…</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {hasAbsensi(m) ? (
                          <DropdownMenuLabel className="font-normal text-muted-foreground">{HAS_ABSENSI}</DropdownMenuLabel>
                        ) : (
                          <>
                            {m.cancelledReason ? (
                              <DropdownMenuItem disabled={restore.isPending} onSelect={() => restore.mutate(m.id)}>
                                Batal dibatalkan
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem onSelect={() => setOpen({ kind: 'cancel', meeting: m })}>Batalkan…</DropdownMenuItem>
                            )}
                            <DropdownMenuItem variant="destructive" onSelect={() => setOpen({ kind: 'delete', meeting: m })}>
                              Hapus…
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
      {open?.kind === 'cancel' && (
        <ReasonDialog
          title={`Batalkan pertemuan ${formatHariTanggal(open.meeting.date)}?`}
          description="Pertemuan ini tetap terlihat di daftar dan Kalender, dicoret dengan alasannya. Bisa dikembalikan nanti."
          confirmLabel="Batalkan pertemuan"
          placeholder="Contoh: Nyepi"
          maxLength={200}
          pending={cancel.isPending}
          onSubmit={(reason) => cancel.mutate({ id: open.meeting.id, reason })}
          onClose={close}
        />
      )}
      {open?.kind === 'delete' && <DeleteMeetingDialog meeting={open.meeting} onDeleted={close} onClose={close} />}
      {open?.kind === 'edit' && (
        <MeetingForm
          meeting={open.meeting}
          usualRoom={usualRoomOf(open.meeting, offering.slots)}
          offering={{ id: offering.id, termId: offering.term.id, courseId: offering.course.id, title: `${offering.course.code} ${offering.course.name}`, cohort: offering.cohort }}
          onClose={close}
        />
      )}
    </section>
  )
}
