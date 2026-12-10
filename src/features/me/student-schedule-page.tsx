import { WeekCalendar } from '@/features/offerings/week-calendar'
import { useMyKrs } from './use-my'

export function StudentSchedulePage() {
  const { data, isLoading } = useMyKrs()
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat jadwal.</p>
  if (!data.term)
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">Jadwal</h1>
        <p className="text-muted-foreground">Belum ada semester aktif</p>
      </div>
    )
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">Jadwal</h1>
      <p className="text-sm text-muted-foreground">{data.term.name}</p>
      {data.items.length === 0 ? (
        <p className="text-muted-foreground">KRS untuk semester ini belum tersedia</p>
      ) : (
        <WeekCalendar classes={data.items} describe={(i) => ({ title: i.course.name, subtitle: i.lecturers.join(', ') || 'Dosen belum ditentukan' })} />
      )}
    </div>
  )
}
