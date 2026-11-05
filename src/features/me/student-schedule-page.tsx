import { WeekView } from '@/features/offerings/week-view'
import { slotEntries } from '@/lib/schedule'
import { useMyKrs } from './use-my'

export function StudentSchedulePage() {
  const { data, isLoading } = useMyKrs()
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat jadwal.</p>
  if (!data.term) return <p className="text-muted-foreground">Belum ada semester aktif</p>
  const entries = slotEntries(data.items, (i) => ({ title: i.course.name, subtitle: i.lecturers.join(', ') || 'Dosen belum ditentukan' }))
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">Jadwal</h1>
      <p className="text-sm text-muted-foreground">{data.term.name}</p>
      {data.items.length === 0 ? (
        <p className="text-muted-foreground">KRS untuk semester ini belum tersedia</p>
      ) : entries.length === 0 ? (
        <p className="text-muted-foreground">Belum ada jadwal kuliah</p>
      ) : (
        <WeekView entries={entries} />
      )}
    </div>
  )
}
