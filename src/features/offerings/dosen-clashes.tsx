import { type Clash, clashLine } from '@/lib/schedule'

// A dosen who already teaches another class at the same time, shown where the dosen is chosen (SAK-102). Warned only:
// the save went through, as on the jadwal
export function DosenClashes({ clashes }: { clashes: Clash[] }) {
  if (clashes.length === 0) return null
  return (
    <div className="w-full rounded-md border border-amber-500/50 bg-amber-500/5 p-2 text-sm" role="status">
      <p className="font-medium">Bentrok jadwal dosen (tetap tersimpan):</p>
      <ul className="mt-1 list-disc pl-5">
        {clashes.map((c, i) => (
          <li key={i}>{clashLine(c)}</li>
        ))}
      </ul>
    </div>
  )
}
