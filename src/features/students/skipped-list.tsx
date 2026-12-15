import { type Skip, skipLine } from '@/lib/bulk-result'

// A bulk preview's students that will be skipped, each with the API's reason; nothing when none
export function SkippedList({ skipped }: { skipped: Skip[] }) {
  if (skipped.length === 0) return null
  return (
    <div className="text-sm">
      <p>{skipped.length} mahasiswa dilewati:</p>
      <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-muted-foreground">
        {skipped.map((s) => (
          <li key={s.id} className="wrap-break-word">
            {skipLine(s)}
          </li>
        ))}
      </ul>
    </div>
  )
}
