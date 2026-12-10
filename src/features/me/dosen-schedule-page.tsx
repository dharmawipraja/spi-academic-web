import { WeekCalendar } from '@/features/offerings/week-calendar'
import { useMyTeaching } from './use-my'

export function DosenSchedulePage() {
  const { data, isLoading } = useMyTeaching()
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat jadwal.</p>
  if (!data.term)
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">Jadwal</h1>
        <p className="text-muted-foreground">Belum ada semester aktif</p>
      </div>
    )
  // The list also holds a closed semester's classes while their nilai can still be filled; this week is the running one's
  const items = data.items.filter((o) => o.term.id === data.term?.id)
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold">Jadwal</h1>
      <p className="text-sm text-muted-foreground">{data.term.name}</p>
      {/* Classes without a jadwal yet are named under the calendar, so the page and Kelas Saya agree */}
      {items.length === 0 ? (
        <p className="text-muted-foreground">Belum ada kelas kuliah yang Anda ampu semester ini</p>
      ) : (
        <WeekCalendar classes={items} describe={(o) => ({ title: o.course.name, subtitle: `Kelas ${o.cohort.name}` })} />
      )}
    </div>
  )
}
