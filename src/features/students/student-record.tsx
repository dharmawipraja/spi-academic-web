import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { canCancelContinue, canContinue } from '@/lib/student-form'
import { recordSteps } from '@/lib/student-record'
import type { Student } from './student-table'

type Btn = { label: string; onClick: () => void; destructive?: boolean }
export type StudentRecordActions = { onEdit: () => void; onEditStatus: () => void; onUpload: () => void; onCancelLulus: () => void; onContinue: () => void; onCancelContinue: () => void; onRestoreWisuda: () => void; onAlumni: () => void }

// The three statuses as steps, top to bottom, each with the actions that fit where the student is
export function StudentRecord({ student: s, actions }: { student: Student; actions: StudentRecordActions }) {
  const g = s.graduation
  const links: Record<string, React.ReactNode> = {
    perkuliahan: g && (
      <a href={g.laporan.url} target="_blank" rel="noreferrer" className="underline">
        Buka laporan di Drive
      </a>
    ),
    wisuda: g && g.wisudaStatus !== 'keluar_wisuda' && (
      <Link to="/manajemen/wisuda" search={{ round: g.roundId ?? 'menunggu' }} className="underline">
        Buka di halaman Wisuda
      </Link>
    ),
  }
  // Batalkan lulus only while nothing downstream has happened: still Bisa wisuda, fee unpaid, no Status alumni, no later program
  const cancellable = s.status === 'lulus' && g?.wisudaStatus === 'bisa_wisuda' && !g.feePaid && !s.alumni && !s.hasLaterProgram
  const buttons: Record<string, Btn[]> = {
    perkuliahan: [
      // Every program has a magang, so only a Training student can be given the laporan; a graduate with no wisuda record (old data) gets theirs here too
      (s.status === 'training' || (s.status === 'lulus' && !g)) && { label: 'Unggah laporan akhir', onClick: actions.onUpload },
      // The wrong PDF, or a file lost in Drive: also for a graduate. Not for Keluar wisuda, where a new laporan brings the student back in.
      g && g.wisudaStatus !== 'keluar_wisuda' && { label: 'Ganti laporan', onClick: actions.onUpload },
      s.status !== 'lulus' && s.status !== 'naik_program' && { label: 'Ubah status perkuliahan', onClick: actions.onEditStatus },
      canContinue(s) && { label: 'Lanjut program', onClick: actions.onContinue },
      canCancelContinue(s) && { label: 'Batalkan lanjut program', onClick: actions.onCancelContinue, destructive: true },
      cancellable && { label: 'Batalkan lulus', onClick: actions.onCancelLulus, destructive: true },
    ].filter((b): b is Btn => !!b),
    wisuda: g?.wisudaStatus === 'keluar_wisuda' ? [{ label: 'Batalkan keluar wisuda', onClick: actions.onRestoreWisuda }] : [],
    // Named in full: the panel's footer has its own Ubah, for the student's data
    alumni: s.status === 'lulus' ? [{ label: 'Ubah status alumni', onClick: actions.onAlumni }] : [],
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
            {step.checklist && step.checklist.length > 0 && (
              // A missing requirement in red with ✗, so it stands out from the met ones
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                <span className="text-muted-foreground">Syarat lulus:</span>
                {step.checklist.map((c) => (
                  <span key={c.label} className={c.state === 'met' ? 'text-green-700 dark:text-green-400' : 'font-medium text-destructive'}>
                    <span aria-hidden>{c.state === 'met' ? '✓' : '✗'}</span> {c.label}
                    <span className="sr-only">{c.state === 'met' ? ' (terpenuhi)' : ' (belum)'}</span>
                  </span>
                ))}
              </div>
            )}
            {links[step.key] && <div className="mt-1">{links[step.key]}</div>}
            {buttons[step.key]?.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {buttons[step.key].map(({ label, onClick, destructive }) => (
                  <Button key={label} type="button" size="sm" variant={destructive ? 'destructive' : 'outline'} onClick={onClick}>
                    {label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
