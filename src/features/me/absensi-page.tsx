import { getRouteApi } from '@tanstack/react-router'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { components } from '@/lib/api/schema'
import { absensiLines, myMeetingState } from '@/lib/attendance'
import { formatHariTanggal } from '@/lib/meetings'
import { jamRange } from '@/lib/schedule'
import { useMyAbsensi } from './use-my'

type Item = components['schemas']['MyAbsensi']['items'][number]
const route = getRouteApi('/_auth/mahasiswa/absensi')

const TONE = { normal: 'font-medium', pending: 'text-amber-700 dark:text-amber-400', muted: 'text-muted-foreground' } as const

/** Absensi saya (SAK-7): the student's own absensi per mata kuliah, as the dosen recorded it. A record only. */
export function AbsensiPage() {
  const { termId } = route.useSearch()
  const navigate = route.useNavigate()
  const { data, isLoading } = useMyAbsensi(termId)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Absensi</h1>
        {data && data.terms.length > 1 && data.term && (
          <Select value={data.term.id} onValueChange={(v) => navigate({ search: { termId: v }, replace: true })}>
            <SelectTrigger className="w-48" aria-label="Semester">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {data.terms.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {isLoading ? (
        <p className="text-muted-foreground">Memuat...</p>
      ) : !data ? (
        <p className="text-sm text-destructive">Gagal memuat absensi.</p>
      ) : !data.term ? (
        <p className="text-muted-foreground">Belum ada absensi</p>
      ) : (
        <>
          {data.terms.length <= 1 && <p className="text-sm text-muted-foreground">{data.term.name}</p>}
          {data.items.length === 0 ? (
            <p className="text-muted-foreground">Belum ada kelas kuliah di semester ini</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {data.items.map((i) => (
                <ClassAbsensi key={i.offeringId} item={i} twice={data.items.filter((x) => x.course.code === i.course.code).length > 1} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

// twice: the mata kuliah is in two kelas this semester (moved mid-semester), so each card names its kelas
function ClassAbsensi({ item, twice }: { item: Item; twice: boolean }) {
  const [counts, held] = absensiLines(item.counts)
  return (
    <li className="rounded-md border">
      <details className="group">
        <summary className="cursor-pointer list-none p-3 [&::-webkit-details-marker]:hidden">
          <p className="font-medium wrap-break-word">
            {item.course.code} {item.course.name}
          </p>
          {twice && <p className="text-sm text-muted-foreground">Kelas {item.kelas}</p>}
          <p className="text-sm">{counts}</p>
          <p className="text-sm text-muted-foreground">
            {held}
            <span className="ml-1 group-open:hidden">· lihat pertemuan</span>
          </p>
        </summary>
        <div className="border-t p-3">
          {item.meetings.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada pertemuan</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {item.meetings.map((m) => {
                const state = myMeetingState(m)
                return (
                  <li key={m.id} className="py-2 text-sm first:pt-0 last:pb-0">
                    <div className="flex flex-wrap justify-between gap-x-3">
                      <span className={m.cancelled ? 'text-muted-foreground' : ''}>
                        {m.number ? `Pertemuan ${m.number} · ` : ''}
                        {formatHariTanggal(m.date)} · {jamRange(m.startsAt, m.endsAt)}
                      </span>
                      <span className={TONE[state.tone]}>{state.label}</span>
                    </div>
                    {m.materi && <p className="text-muted-foreground wrap-break-word">Materi Pokok: {m.materi}</p>}
                  </li>
                )
              })}
            </ul>
          )}
          <p className="mt-3 text-sm text-muted-foreground">
            Ada yang keliru? Hubungi {item.lecturers.length ? `dosennya: ${item.lecturers.join(', ')}` : 'Bagian Akademik'}.
          </p>
        </div>
      </details>
    </li>
  )
}
