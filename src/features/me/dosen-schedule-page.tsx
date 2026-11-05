import { WeekView } from '@/features/offerings/week-view'
import { slotEntries } from '@/lib/schedule'
import { useMyTeaching } from './use-my'

export function DosenSchedulePage() {
  const { data, isLoading } = useMyTeaching()
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat jadwal.</p>
  if (!data.term) return <p className="text-muted-foreground">Belum ada semester aktif</p>
  const entries = slotEntries(data.items, (o) => ({ title: o.course.name, subtitle: `Kelas ${o.cohort.name}` }))
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">Jadwal</h1>
      <p className="text-sm text-muted-foreground">{data.term.name}</p>
      {entries.length === 0 ? <p className="text-muted-foreground">Belum ada jadwal mengajar</p> : <WeekView entries={entries} />}
    </div>
  )
}
