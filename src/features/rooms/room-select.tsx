import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

// The Select can't hold '' as a value, so "Tanpa ruang" is this sentinel inside it and '' outside
const NO_ROOM = 'none'

type PickerRoom = { id: string; name: string; inactive: boolean }

/** The Ruang picker: "Tanpa ruang" ('') first, then `rooms` (from pickerRooms). `busy` marks rooms taken at this time. */
export function RoomSelect({ rooms, value, onChange, busy, disabled, id, className, 'aria-label': ariaLabel }: {
  rooms: PickerRoom[]
  value: string
  onChange: (roomId: string) => void
  busy?: ReadonlySet<string | null>
  disabled?: boolean
  id?: string
  className: string
  'aria-label'?: string
}) {
  return (
    <Select disabled={disabled} value={value || NO_ROOM} onValueChange={(v) => onChange(v === NO_ROOM ? '' : v)}>
      <SelectTrigger id={id} className={className} aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_ROOM}>Tanpa ruang</SelectItem>
        {rooms.map((r) => (
          <SelectItem key={r.id} value={r.id}>
            {r.name}
            {r.inactive && <span className="text-muted-foreground"> · sudah dinonaktifkan</span>}
            {busy?.has(r.id) && <span className="text-muted-foreground"> · sudah dipakai di jam ini</span>}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
