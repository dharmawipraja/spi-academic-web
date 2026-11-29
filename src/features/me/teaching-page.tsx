import { Link } from '@tanstack/react-router'
import { NilaiProgress } from '@/features/offerings/nilai-progress'
import { formatSlot } from '@/lib/schedule'
import { PenggantiMeetings } from './dosen-meetings'
import { useMyTeaching } from './use-my'

export function TeachingPage() {
  const { data, isLoading } = useMyTeaching()
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat kelas.</p>
  if (!data.term) return <p className="text-muted-foreground">Belum ada semester aktif</p>
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">Kelas kuliah saya</h1>
      <p className="text-sm text-muted-foreground">{data.term.name}</p>
      {data.items.length === 0 && <p className="text-muted-foreground">Belum ada kelas yang Anda ampu</p>}
      <PenggantiMeetings />
      {data.items.map((o) => (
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
    </div>
  )
}
