import { useQuery } from '@tanstack/react-query'
import { Link, useRouteContext } from '@tanstack/react-router'
import { api, unwrap } from '@/lib/api/client'
import { absensiToFill, meetingsOn, nilaiToFinish } from '@/lib/dosen-home'
import type { WeekMeeting } from '@/lib/dosen-home'
import { nowWitaTime, todayWita } from '@/lib/format'
import { asPengganti, fillState, formatHariTanggal } from '@/lib/meetings'
import { jamRange } from '@/lib/schedule'
import { useMyTeaching } from './use-my'

const SHOWN = 5

// The Beranda dosen: today's meetings, then what is still theirs to do (absensi, nilai of a closed semester, nilai
// laporan and TA), each opening the page where it is done
export function DosenHome() {
  const { me } = useRouteContext({ from: '/_auth' })
  const [today, now] = [todayWita(), nowWitaTime()]
  const meetings = useQuery({ queryKey: ['my-teaching-meetings'], queryFn: async () => unwrap(await api.GET('/api/me/teaching-meetings')) })
  const teaching = useMyTeaching()
  // Under the Nilai page's key, so a nilai saved there refreshes this count
  const grading = useQuery({
    queryKey: ['nilai-students', 'to-grade'],
    queryFn: async () => unwrap(await api.GET('/api/me/nilai-students', { params: { query: { page: 1, pageSize: 1 } } })),
  })
  const todays = meetingsOn(meetings.data?.items ?? [], today)
  const absensi = absensiToFill(meetings.data?.items ?? [], today, now)
  const nilai = nilaiToFinish(teaching.data?.items ?? [])
  const toGrade = grading.data?.toGrade ?? 0
  const loading = meetings.isLoading || teaching.isLoading || grading.isLoading
  const failed = meetings.isError || teaching.isError || grading.isError

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold wrap-break-word">Selamat datang, {me.name}</h1>
        <p className="text-sm text-muted-foreground">
          {formatHariTanggal(today)}
          {teaching.data?.term && ` · ${teaching.data.term.name}`}
        </p>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Hari ini</h2>
        {meetings.isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : meetings.isError ? (
          <p className="text-sm text-destructive">Gagal memuat pertemuan.</p>
        ) : todays.length === 0 ? (
          <p className="text-sm text-muted-foreground">Tidak ada pertemuan hari ini.</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {todays.map((m) => (
              <li key={m.id} className="p-3 text-sm">
                <MeetingLink m={m}>
                  <span className="font-medium">
                    {jamRange(m.startsAt, m.endsAt)}
                  </span>{' '}
                  · {m.offering.course.code} {m.offering.course.name}
                </MeetingLink>
                <p className="text-muted-foreground">
                  Kelas {m.offering.cohort.name}
                  {m.room && ` · ${m.room.name}`}
                  {teaching.data && asPengganti(m, teaching.data.items.some((o) => o.id === m.offeringId)) && ' · sebagai dosen pengganti'}
                </p>
                {m.cancelledReason && <p className="text-muted-foreground">Batal · {m.cancelledReason}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Perlu dikerjakan</h2>
        {loading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : failed ? (
          <p className="text-sm text-destructive">Gagal memuat daftar yang perlu dikerjakan.</p>
        ) : absensi.length === 0 && nilai.length === 0 && toGrade === 0 ? (
          <p className="text-sm text-muted-foreground">Tidak ada yang perlu dikerjakan.</p>
        ) : (
          <>
            {absensi.length > 0 && (
              <div className="flex flex-col gap-1">
                <h3 className="text-sm text-muted-foreground">Absensi belum lengkap ({absensi.length} pertemuan)</h3>
                <ul className="divide-y rounded-md border">
                  {absensi.slice(0, SHOWN).map((m) => (
                    <li key={m.id} className="p-3 text-sm">
                      <Link to="/dosen/pertemuan/$id" params={{ id: m.id }} className="block underline-offset-4 hover:underline">
                        <span className="font-medium">{formatHariTanggal(m.date)}</span> · {m.offering.course.code} {m.offering.course.name} · Kelas {m.offering.cohort.name}
                      </Link>
                      <p className="text-amber-700 dark:text-amber-400">{fillState(m)}</p>
                    </li>
                  ))}
                </ul>
                {absensi.length > SHOWN && <p className="text-sm text-muted-foreground">dan {absensi.length - SHOWN} pertemuan lain</p>}
              </div>
            )}
            {nilai.length > 0 && (
              <div className="flex flex-col gap-1">
                <h3 className="text-sm text-muted-foreground">Nilai belum lengkap, semester sudah ditutup (nilai hanya bisa diisi dalam 14 hari setelah ditutup)</h3>
                <ul className="divide-y rounded-md border">
                  {nilai.map((o) => (
                    <li key={o.id} className="p-3 text-sm">
                      <Link to="/dosen/kelas/$id" params={{ id: o.id }} className="block underline-offset-4 hover:underline">
                        <span className="font-medium">
                          {o.course.code} {o.course.name}
                        </span>{' '}
                        · Kelas {o.cohort.name}
                      </Link>
                      <p className="text-amber-700 dark:text-amber-400">
                        {o.nilaiComplete}/{o.nilaiTotal} mahasiswa lengkap · {o.term.name}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {toGrade > 0 && (
              <Link to="/dosen/nilai" className="rounded-md border p-3 text-sm underline-offset-4 hover:underline">
                <span className="font-medium">{toGrade} nilai laporan & TA</span> belum diisi
              </Link>
            )}
          </>
        )}
      </section>
    </div>
  )
}

// A meeting opens its absensi once it has a list, as in the Pertemuan list; one not held yet is text
function MeetingLink({ m, children }: { m: WeekMeeting; children: React.ReactNode }) {
  if (!m.attendance) return <p className={m.cancelledReason ? 'text-muted-foreground' : ''}>{children}</p>
  return (
    <Link to="/dosen/pertemuan/$id" params={{ id: m.id }} className="block underline-offset-4 hover:underline">
      {children}
    </Link>
  )
}
