import { Link } from '@tanstack/react-router'
import { NilaiProgress } from '@/features/offerings/nilai-progress'
import { formatSlot } from '@/lib/schedule'
import { PenggantiMeetings } from './dosen-meetings'
import { useMyTeaching } from './use-my'

type Item = NonNullable<ReturnType<typeof useMyTeaching>['data']>['items'][number]

// The running semester's classes, then those of a semester closed less than 14 days ago, whose nilai the dosen can still
// fill (owner ruling R5); each under its own semester's name, in the API's order
export function TeachingPage() {
  const { data, isLoading } = useMyTeaching()
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat kelas.</p>
  if (!data.term && data.items.length === 0)
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">Kelas kuliah saya</h1>
        <p className="text-muted-foreground">Belum ada semester aktif</p>
      </div>
    )
  const groups = new Map<string, Item[]>()
  for (const o of data.items) groups.set(o.term.id, [...(groups.get(o.term.id) ?? []), o])
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">Kelas kuliah saya</h1>
      {data.term && !groups.has(data.term.id) && (
        <>
          <p className="text-sm text-muted-foreground">{data.term.name}</p>
          <p className="text-muted-foreground">Belum ada kelas yang Anda ampu</p>
        </>
      )}
      <PenggantiMeetings />
      {[...groups.values()].map((items) => (
        <section key={items[0].term.id} className="flex flex-col gap-3">
          <h2 className="text-sm text-muted-foreground">
            {items[0].term.name}
            {items[0].termClosed && ' · sudah ditutup; nilai hanya bisa diisi dalam 14 hari setelah ditutup'}
          </h2>
          {items.map((o) => (
            <Link key={o.id} to="/dosen/kelas/$id" params={{ id: o.id }} className="rounded-md border p-3 hover:bg-muted">
              <p className="font-medium wrap-break-word">
                {o.course.code} {o.course.name}
              </p>
              <p className="text-sm text-muted-foreground">
                Kelas {o.cohort.name} · {o.studentCount} mahasiswa
              </p>
              <NilaiProgress complete={o.nilaiComplete} total={o.nilaiTotal} />
              {o.slots.map((s, i) => (
                <p key={i} className="text-sm">
                  {formatSlot(s)}
                </p>
              ))}
            </Link>
          ))}
        </section>
      ))}
    </div>
  )
}
