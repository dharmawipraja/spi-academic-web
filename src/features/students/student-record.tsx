import { Link } from '@tanstack/react-router'
import { recordSteps } from '@/lib/student-record'
import type { Student } from './student-table'

export type StudentRecordActions = { onEdit: () => void; onUpload: () => void; onCancelLulus: () => void; onAlumni: () => void }

// The three statuses as steps, top to bottom. `actions` is left out for Staf Keuangan; linkWisuda is for Staf Akademik only.
export function StudentRecord({ student: s, linkWisuda }: { student: Student; linkWisuda: boolean; actions?: StudentRecordActions }) {
  const g = s.graduation
  const links: Record<string, React.ReactNode> = {
    perkuliahan: g && (
      <a href={g.laporan.url} target="_blank" rel="noreferrer" className="underline">
        Buka laporan di Drive
      </a>
    ),
    wisuda: g && linkWisuda && g.wisudaStatus !== 'keluar_wisuda' && (
      <Link to="/manajemen/wisuda" search={{ round: g.roundId ?? 'menunggu' }} className="underline">
        Buka di halaman Wisuda
      </Link>
    ),
  }
  return (
    <ol className="border-b px-4 py-3">
      {recordSteps(s).map((step, i, all) => (
        <li key={step.key} className={`relative grid grid-cols-[1rem_1fr] gap-3 ${i < all.length - 1 ? 'pb-4' : ''}`}>
          {i < all.length - 1 && <span aria-hidden className="absolute top-4 bottom-0 left-[7px] w-0.5 bg-border" />}
          <span aria-hidden className={`z-10 mt-1 size-3.5 rounded-full border-2 ${step.started ? 'border-green-600 bg-green-600' : 'border-border bg-background'}`} />
          <div className="min-w-0 text-sm">
            <div className="text-xs text-muted-foreground">{step.title}</div>
            {step.status && (
              <div className="mt-1 flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${step.tone}`}>{step.status}</span>
                {step.date && <span>{step.date}</span>}
              </div>
            )}
            {step.lines.map((line) => (
              <div key={line} className="mt-1 text-muted-foreground">
                {line}
              </div>
            ))}
            {links[step.key] && <div className="mt-1">{links[step.key]}</div>}
          </div>
        </li>
      ))}
    </ol>
  )
}
