import { Link, useRouteContext } from '@tanstack/react-router'
import { WisudaCard } from '@/features/graduation/wisuda-card'
import { todayWita } from '@/lib/format'
import { LEVEL_LABELS } from '@/lib/labels'
import { formatHariTanggal } from '@/lib/meetings'
import { studentFinal } from '@/lib/nilai'
import { jam, jamRange } from '@/lib/schedule'
import type { AheadDay } from '@/lib/student-home'
import { aheadDays, aheadLabels, alpaMeetings, magangCard, movedLabel, NEW_DAYS, newNilai } from '@/lib/student-home'
import { useMyAbsensi, useMyDataDiri, useMyMagang, useMyMeetingsAhead, useMyNilai } from './use-my'

const SHOWN = 5

// The Beranda mahasiswa (SAK-8): today's classes, the nilai that came in lately and the Alpa to check, each read from its
// own page's data, then the Wisuda card once it applies
export function StudentHome() {
  const { me } = useRouteContext({ from: '/_auth' })
  const meetings = useMyMeetingsAhead()
  const nilai = useMyNilai()
  const absensi = useMyAbsensi()
  const dataDiri = useMyDataDiri()
  const magang = useMyMagang()
  const today = meetings.data?.today ?? todayWita()
  const days = aheadDays(meetings.data ?? { items: [], movedAway: [] }, today)
  const fresh = nilai.data ? newNilai(nilai.data, today) : []
  const alpa = absensi.data ? alpaMeetings(absensi.data) : []

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold wrap-break-word">Selamat datang, {me.name}</h1>
        <p className="text-sm text-muted-foreground">{formatHariTanggal(today)}</p>
      </div>

      {/* Kontak darurat is optional, so this only reminds (SAK-10); a failed load says so instead of dropping it (SAK-87) */}
      {dataDiri.isError && <p className="text-sm text-destructive">Gagal memuat data diri, jadi kontak darurat Anda belum bisa dicek.</p>}
      {dataDiri.data && !dataDiri.data.emergencyName && (
        <Link to="/mahasiswa/data-diri" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm underline-offset-4 hover:underline dark:border-amber-800 dark:bg-amber-950">
          <span className="font-medium">Kontak darurat belum diisi.</span> Isi orang yang bisa SPI hubungi saat darurat di Data diri.
        </Link>
      )}

      {/* While on magang or waiting for the laporan akhir (SAK-109); a failed load says so */}
      {magang.isError && <p className="text-sm text-destructive">Gagal memuat data magang.</p>}
      {magang.data && magang.data.items.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-medium">Magang</h2>
          {magang.data.items.map((m) => {
            const card = magangCard(m)
            return (
              <div key={m.level} className="rounded-md border px-3 py-2 text-sm">
                <p className="font-medium wrap-break-word">
                  {magang.data.items.length > 1 && `${LEVEL_LABELS[m.level]} · `}
                  {card.title}
                </p>
                {card.lines.map((l) => (
                  <p key={l} className="text-muted-foreground wrap-break-word">
                    {l}
                  </p>
                ))}
                <p className="mt-1">{card.next}</p>
              </div>
            )
          })}
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Hari ini</h2>
        {meetings.isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : meetings.isError ? (
          <p className="text-sm text-destructive">Gagal memuat jadwal kuliah.</p>
        ) : (
          <>
            {!days.today.held && <p className="text-sm text-muted-foreground">Tidak ada kuliah hari ini.</p>}
            <MeetingList day={days.today} />
            {/* Every day up to the next class day, whether or not today has a class (SAK-77, owner 2026-12-13) */}
            {days.later.map((d) => (
              <div key={d.date} className="flex flex-col gap-1">
                <h3 className="text-sm text-muted-foreground">
                  {d.next ? 'Kuliah berikutnya: ' : ''}
                  {formatHariTanggal(d.date)}
                </h3>
                <MeetingList day={d} />
              </div>
            ))}
            {!days.later.some((d) => d.next) && <p className="text-sm text-muted-foreground">Belum ada kuliah lagi yang terjadwal semester ini.</p>}
          </>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-medium">Nilai baru</h2>
          <Link to="/mahasiswa/nilai" className="text-sm underline-offset-4 hover:underline">
            Lihat nilai
          </Link>
        </div>
        {nilai.isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : nilai.isError ? (
          <p className="text-sm text-destructive">Gagal memuat nilai.</p>
        ) : !fresh.length ? (
          <p className="text-sm text-muted-foreground">Tidak ada nilai baru dalam {NEW_DAYS} hari terakhir.</p>
        ) : (
          <ul className="divide-y rounded-md border text-sm">
            {fresh.slice(0, SHOWN).map((n) => {
              const f = studentFinal(n.final)
              return (
                <li key={n.key} className="flex items-baseline justify-between gap-3 px-3 py-2">
                  <span className="min-w-0 wrap-break-word">{n.label}</span>
                  <span className={`shrink-0 font-medium tabular-nums ${f.failed ? 'text-destructive' : ''}`}>{f.text}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* A failed load says so: hidden, it would read as no Alpa (SAK-87) */}
      {absensi.isError && (
        <section className="flex flex-col gap-2">
          <h2 className="font-medium">Tercatat Alpa</h2>
          <p className="text-sm text-destructive">Gagal memuat absensi.</p>
        </section>
      )}
      {alpa.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-medium">Tercatat Alpa</h2>
            <Link to="/mahasiswa/absensi" className="text-sm underline-offset-4 hover:underline">
              Lihat absensi
            </Link>
          </div>
          <p className="text-sm text-muted-foreground">
            {absensi.data?.term?.name}. Kalau ada yang keliru, tanyakan ke dosennya selagi masih ingat.
          </p>
          <ul className="divide-y rounded-md border text-sm">
            {alpa.slice(0, SHOWN).map((a) => (
              <li key={a.meeting.id} className="px-3 py-2">
                <span className="wrap-break-word">
                  {a.course.code} {a.course.name}
                </span>
                <span className="block text-muted-foreground">
                  {a.meeting.number ? `Pertemuan ${a.meeting.number} · ` : ''}
                  {formatHariTanggal(a.meeting.date)}
                </span>
              </li>
            ))}
          </ul>
          {alpa.length > SHOWN && <p className="text-sm text-muted-foreground">dan {alpa.length - SHOWN} pertemuan lain</p>}
        </section>
      )}

      <div className="max-w-md">
        <WisudaCard />
      </div>
    </div>
  )
}

// A day's meetings, then those moved off it, which Jadwal still shows on that day (SAK-77)
function MeetingList({ day }: { day: AheadDay }) {
  if (!day.items.length && !day.moved.length) return null
  return (
    <ul className="divide-y rounded-md border text-sm">
      {day.items.map((m) => (
        <li key={m.id} className={`px-3 py-2 ${m.cancelledReason ? 'text-muted-foreground' : ''}`}>
          <p className="wrap-break-word">
            <span className={`font-medium ${m.cancelledReason ? 'line-through' : ''}`}>
              {jamRange(m.startsAt, m.endsAt)}
            </span>{' '}
            · {m.course.code} {m.course.name}
          </p>
          <p className="text-muted-foreground wrap-break-word">
            Kelas {m.kelas}
            {m.room && ` · ${m.room}`}
            {m.lecturers.length > 0 && ` · ${m.lecturers.join(', ')}`}
          </p>
          {aheadLabels(m).map((l) => (
            <p key={l} className={m.cancelledReason ? 'text-destructive' : 'text-amber-700 dark:text-amber-400'}>
              {l}
            </p>
          ))}
        </li>
      ))}
      {day.moved.map((m) => (
        <li key={`moved-${m.id}`} className="px-3 py-2 text-muted-foreground">
          <p className="wrap-break-word">
            <span className="font-medium line-through">{jam(m.originalStartsAt)}</span> · {m.course.code} {m.course.name}
          </p>
          <p className="wrap-break-word">Kelas {m.kelas}</p>
          <p className="text-amber-700 dark:text-amber-400">{movedLabel(m)}</p>
        </li>
      ))}
    </ul>
  )
}
