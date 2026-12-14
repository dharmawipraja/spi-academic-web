import { useQuery } from '@tanstack/react-query'
import { Link, useRouteContext } from '@tanstack/react-router'
import { api, unwrap } from '@/lib/api/client'
import { asPengganti, fillState, formatHariTanggal } from '@/lib/meetings'
import { jamRange } from '@/lib/schedule'

/** A mata kuliah's meetings in the dosen portal: one the dosen teaches opens its absensi; one another dosen teaches says who. */
export function DosenMeetings({ offeringId }: { offeringId: string }) {
  const { me } = useRouteContext({ from: '/_auth' })
  const { data, isError } = useQuery({
    queryKey: ['class-offerings', offeringId, 'meetings'],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/{id}/meetings', { params: { path: { id: offeringId } } })),
  })
  // The dosen's way in to absensi: a failed load says so instead of leaving the section out (SAK-32)
  if (!data && isError) {
    return (
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Pertemuan dan absensi</h2>
        <p className="text-sm text-destructive">Gagal memuat pertemuan.</p>
      </section>
    )
  }
  if (!data?.items.length) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-medium">Pertemuan dan absensi</h2>
      <ul className="divide-y rounded-md border">
        {data.items.map((m) => {
          const mine = m.lecturers.some((l) => l.id === me.id)
          const label = (
            <>
              <span className="font-medium">{m.number ? `Pertemuan ${m.number}` : 'Batal'}</span> · {formatHariTanggal(m.date)} · {jamRange(m.startsAt, m.endsAt)}
            </>
          )
          const state = fillState(m)
          return (
            <li key={m.id} className="p-3 text-sm">
              {mine && m.attendance ? (
                <Link to="/dosen/pertemuan/$id" params={{ id: m.id }} className="block underline-offset-4 hover:underline">
                  {label}
                </Link>
              ) : (
                <p className={m.cancelledReason ? 'text-muted-foreground' : ''}>{label}</p>
              )}
              {state && <p className={state === 'Belum diisi' ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}>{state}</p>}
              {!mine && <p className="text-muted-foreground">{asPengganti(m, false) ? 'Diajar dosen pengganti' : 'Diajar oleh'}: {m.lecturers.map((l) => l.name).join(', ') || 'belum ada'}</p>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * Meetings this dosen teaches on mata kuliah not on their list: as dosen pengganti, or held while they were its dosen before
 * a switch (SAK-107). Each opens its absensi once held.
 */
export function PenggantiMeetings() {
  const { data, isError } = useQuery({ queryKey: ['my-meetings'], queryFn: async () => unwrap(await api.GET('/api/me/meetings')) })
  if (!data && isError) {
    return (
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Pertemuan di kelas kuliah lain</h2>
        <p className="text-sm text-destructive">Gagal memuat pertemuan di kelas kuliah lain.</p>
      </section>
    )
  }
  if (!data?.items.length) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-medium">Pertemuan di kelas kuliah lain</h2>
      <ul className="divide-y rounded-md border">
        {data.items.map((m) => {
          const label = `${formatHariTanggal(m.date)} · ${jamRange(m.startsAt, m.endsAt)} · ${m.offering.course.code} ${m.offering.course.name} · ${m.offering.cohort.name}`
          return (
            <li key={m.id} className="p-3 text-sm">
              {m.attendance ? (
                <Link to="/dosen/pertemuan/$id" params={{ id: m.id }} className="block underline-offset-4 hover:underline">
                  {label}
                </Link>
              ) : (
                <p>{label}</p>
              )}
              {fillState(m) && <p className="text-muted-foreground">{fillState(m)}</p>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
