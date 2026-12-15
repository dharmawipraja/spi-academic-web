import { type Clash, clashLine } from '@/lib/schedule'

// Clashes shown where they are made, one line each. Warned only: the save goes through, as on the jadwal
export function ClashWarning({ title, clashes, className = 'p-3' }: { title: string; clashes: Clash[]; className?: string }) {
  if (clashes.length === 0) return null
  return (
    <div className={`rounded-md border border-amber-500/50 bg-amber-500/5 text-sm ${className}`} role="status">
      <p className="font-medium">{title}</p>
      <ul className="mt-1 list-disc pl-5">
        {clashes.map((c, i) => (
          <li key={i}>{clashLine(c)}</li>
        ))}
      </ul>
    </div>
  )
}

// A dosen who already teaches another class at the same time, shown where the dosen is chosen (SAK-102)
export function DosenClashes({ clashes }: { clashes: Clash[] }) {
  return <ClashWarning title="Bentrok jadwal dosen (tetap tersimpan):" className="w-full p-2" clashes={clashes} />
}
