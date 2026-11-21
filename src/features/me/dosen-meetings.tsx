import { useQuery } from '@tanstack/react-query'
import { Link, useRouteContext } from '@tanstack/react-router'
import { api, unwrap } from '@/lib/api/client'
import { fillState, formatHariTanggal } from '@/lib/meetings'
import { jam } from '@/lib/schedule'

/** A mata kuliah's meetings in the dosen portal: one the dosen teaches opens its absensi; one a pengganti teaches says who. */
export function DosenMeetings({ offeringId }: { offeringId: string }) {
  const { me } = useRouteContext({ from: '/_auth' })
  const { data } = useQuery({
    queryKey: ['class-offerings', offeringId, 'meetings'],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/{id}/meetings', { params: { path: { id: offeringId } } })),
  })
  if (!data?.items.length) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-medium">Pertemuan dan absensi</h2>
      <ul className="divide-y rounded-md border">
        {data.items.map((m) => {
          const mine = m.lecturers.some((l) => l.id === me.id)
          const label = (
            <>
              <span className="font-medium">{m.number ? `Pertemuan ${m.number}` : 'Batal'}</span> · {formatHariTanggal(m.date)} · {jam(m.startsAt)}–{jam(m.endsAt)}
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
              {!mine && <p className="text-muted-foreground">Diajar dosen pengganti: {m.lecturers.map((l) => l.name).join(', ') || 'belum ada'}</p>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Meetings this dosen teaches as dosen pengganti, on mata kuliah that aren't theirs: each opens its absensi once held. */
export function PenggantiMeetings() {
  const { data } = useQuery({ queryKey: ['me', 'meetings'], queryFn: async () => unwrap(await api.GET('/api/me/meetings')) })
  if (!data?.items.length) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-medium">Sebagai dosen pengganti</h2>
      <ul className="divide-y rounded-md border">
        {data.items.map((m) => {
          const label = `${formatHariTanggal(m.date)} · ${jam(m.startsAt)}–${jam(m.endsAt)} · ${m.offering.course.code} ${m.offering.course.name} · ${m.offering.cohort.name}`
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
