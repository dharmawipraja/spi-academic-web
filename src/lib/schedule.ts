export const DAY_LABELS: Record<number, string> = { 1: 'Senin', 2: 'Selasa', 3: 'Rabu', 4: 'Kamis', 5: 'Jumat', 6: 'Sabtu', 7: 'Minggu' }

export function formatSlot(s: { day: number; startsAt: string; endsAt: string; room: string | null }): string {
  return `${DAY_LABELS[s.day]} ${s.startsAt}-${s.endsAt}${s.room ? `, ${s.room}` : ''}`
}

export function groupByDay<T extends { day: number; startsAt: string }>(items: T[]): { day: number; label: string; items: T[] }[] {
  return Object.keys(DAY_LABELS)
    .map(Number)
    .map((day) => ({
      day,
      label: DAY_LABELS[day],
      items: items.filter((i) => i.day === day).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    }))
    .filter((g) => g.items.length > 0)
}

// Times are zero-padded HH:MM, so string comparison orders them.
export function slotTimeError(s: { startsAt: string; endsAt: string }): string | null {
  return s.startsAt && s.endsAt && s.endsAt <= s.startsAt ? 'Jam selesai harus setelah jam mulai' : null
}

type Slot = { day: number; startsAt: string; endsAt: string; room: string | null }

// One WeekView entry per slot of every offering.
export function slotEntries<T extends { slots: Slot[] }>(items: T[], describe: (item: T) => { title: string; subtitle: string }) {
  return items.flatMap((item) => item.slots.map((s) => ({ ...s, ...describe(item) })))
}
