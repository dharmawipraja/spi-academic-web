import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { fillState, formatHariTanggal, meetingLabels, usualRoomOf } from '@/lib/meetings'
import type { Meeting } from '@/lib/meetings'
import { jamRange } from '@/lib/schedule'
import { MeetingForm } from './meeting-form'

type Offering = components['schemas']['ClassOfferingDetail']

/** Pertemuan: every meeting of the mata kuliah, built from its weekly jadwal; Ubah changes one date only. */
export function MeetingsList({ offering, locked }: { offering: Offering; locked: boolean }) {
  // Under ['class-offerings'], so saving the weekly jadwal or the dosen refreshes it too
  const { data, isLoading, isError } = useQuery({
    queryKey: ['class-offerings', offering.id, 'meetings'],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/{id}/meetings', { params: { path: { id: offering.id } } })),
  })
  const [open, setOpen] = useState<Meeting | null>(null)
  const items = data?.items ?? []
  const toCheck = items.filter((m) => m.needsCheck).length

  return (
    <section id="pertemuan" className="flex flex-col gap-2">
      <h2 className="font-medium">Pertemuan{items.length > 0 && <span className="ml-2 text-sm font-normal text-muted-foreground">{items.filter((m) => m.number).length} pertemuan</span>}</h2>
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
                    <Button variant="outline" size="sm" aria-label={`Ubah pertemuan ${formatHariTanggal(m.date)}`} onClick={() => setOpen(m)}>
                      Ubah
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
      {open && (
        <MeetingForm
          meeting={open}
          usualRoom={usualRoomOf(open, offering.slots)}
          offering={{ id: offering.id, termId: offering.term.id, courseId: offering.course.id, title: `${offering.course.code} ${offering.course.name}`, cohort: offering.cohort }}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  )
}
