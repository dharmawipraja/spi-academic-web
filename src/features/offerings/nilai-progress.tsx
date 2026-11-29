import { Check } from 'lucide-react'
import { progressText } from '@/lib/nilai'

/** "nilai 18/24 lengkap" as muted text with a thin bar; nothing when the kelas kuliah has no nilai to enter. */
export function NilaiProgress({ complete, total }: { complete: number; total: number }) {
  if (total <= 0) return null
  const done = complete >= total
  return (
    <div className="mt-1 flex max-w-48 flex-col gap-1 text-xs font-normal text-muted-foreground tabular-nums" aria-label={`${complete} dari ${total} nilai terisi`}>
      <span className="flex items-center gap-1">
        {done && <Check className="size-3" aria-hidden />}
        {done ? 'nilai lengkap' : progressText(complete, total)}
      </span>
      <span className="h-1 rounded-full bg-muted" aria-hidden>
        <span className="block h-full rounded-full bg-primary" style={{ width: `${(complete / total) * 100}%` }} />
      </span>
    </div>
  )
}
