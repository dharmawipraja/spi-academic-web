import { Link } from '@tanstack/react-router'
import type { ComponentProps, ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { canCancelContinue, canContinue } from '@/lib/student-form'
import { type RecordStep, type SyaratItem, recordSteps } from '@/lib/student-record'
import { cn } from '@/lib/utils'
import type { Student } from './student-table'

export type StepActions = { onEditStatus?: () => void; onUpload: () => void; onCancelLulus: () => void; onContinue: () => void; onCancelContinue: () => void; onRestoreWisuda: () => void; onAlumni: () => void }
type Btn = { label: string; onClick: () => void }
// Just above lg with the sidebar open a card is about 120px wide, so a long label wraps instead of spilling out.
// Outline buttons also set their text colour, or a not-started (muted) card would make them look disabled.
const WRAP = 'h-auto min-h-7 max-w-full py-1 whitespace-normal text-left'

// While another card is being edited. aria-disabled, not disabled: a disabled button gets no hover or focus, so the reason would never show
export function GuardedButton({ locked, onClick, className, ...props }: ComponentProps<typeof Button> & { locked: boolean }) {
  const button = (
    <Button
      {...props}
      aria-disabled={locked || undefined}
      className={cn('aria-disabled:cursor-not-allowed aria-disabled:opacity-50', className)}
      // A click, Enter or Space all arrive here
      onClick={locked ? (e) => e.preventDefault() : onClick}
    />
  )
  if (!locked) return button
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent>Selesaikan atau batalkan perubahan dulu</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

const LOOK: Record<SyaratItem['state'], { mark: string; tone: string }> = {
  met: { mark: '✓', tone: 'text-green-700 dark:text-green-400' },
  open: { mark: '○', tone: 'text-amber-700 dark:text-amber-400' },
  // Only what blocks the next step is red, so it stands out
  blocking: { mark: '✗', tone: 'font-medium text-destructive' },
}

function Syarat({ item }: { item: SyaratItem }) {
  const { mark, tone } = LOOK[item.state]
  const next =
    item.key === 'magang' && item.next ? (
      <Link to="/manajemen/magang" search={{ view: 'in_house' }} className="underline">
        {item.next}
      </Link>
    ) : (
      item.next
    )
  return (
    <li className={tone}>
      <span aria-hidden>{mark}</span> {item.label}
      <span className="sr-only">{item.state === 'met' ? ' (terpenuhi)' : ' (belum)'}</span>
      {next && <> · {next}</>}
    </li>
  )
}

// Perkuliahan, Wisuda and Alumni side by side, each with the actions that fit where the student is
export function RecordSteps({ student: s, actions, locked }: { student: Student; actions: StepActions; locked: boolean }) {
  const g = s.graduation
  const links: Partial<Record<RecordStep['key'], ReactNode>> = {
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
  const only = (list: (Btn | false | null | undefined)[]) => list.filter((b): b is Btn => !!b)
  const buttons: Record<RecordStep['key'], Btn[]> = {
    perkuliahan: only([
      // Every program has a magang, so only a Training student can be given the laporan; a graduate with no wisuda record (old data) gets theirs here too
      (s.status === 'training' || (s.status === 'lulus' && !g)) && { label: 'Unggah laporan akhir', onClick: actions.onUpload },
      // The wrong PDF, or a file lost in Drive: also for a graduate. Not for Keluar wisuda, where a new laporan brings the student back in.
      g && g.wisudaStatus !== 'keluar_wisuda' && { label: 'Ganti laporan', onClick: actions.onUpload },
      s.status !== 'lulus' && s.status !== 'naik_program' && actions.onEditStatus && { label: 'Ubah status perkuliahan', onClick: actions.onEditStatus },
      canContinue(s) && { label: 'Lanjut program', onClick: actions.onContinue },
    ]),
    wisuda: g?.wisudaStatus === 'keluar_wisuda' ? [{ label: 'Batalkan keluar wisuda', onClick: actions.onRestoreWisuda }] : [],
    alumni: s.status === 'lulus' ? [{ label: 'Ubah status alumni', onClick: actions.onAlumni }] : [],
  }
  // Undo actions are quiet links; their confirm dialog keeps the red button
  const undo: Partial<Record<RecordStep['key'], Btn[]>> = {
    perkuliahan: only([
      canCancelContinue(s) && { label: 'Batalkan lanjut program…', onClick: actions.onCancelContinue },
      cancellable && { label: 'Batalkan lulus…', onClick: actions.onCancelLulus },
    ]),
  }

  return (
    <ol className="grid gap-3 lg:grid-cols-3">
      {recordSteps(s).map((step) => (
        <li key={step.key} className={cn('flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm', !step.started && 'bg-muted/50 text-muted-foreground')}>
          <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{step.title}</h2>
          {step.status && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${step.tone}`}>{step.status}</span>
              {step.date && <span>{step.date}</span>}
            </div>
          )}
          {step.lines.map((line) => (
            <div key={line} className="text-muted-foreground">
              {line}
            </div>
          ))}
          {step.checklist && step.checklist.length > 0 && (
            <div className="mt-1">
              <div className="text-muted-foreground">Syarat lulus:</div>
              <ul>
                {step.checklist.map((c) => (
                  <Syarat key={c.key} item={c} />
                ))}
              </ul>
            </div>
          )}
          {links[step.key] && <div>{links[step.key]}</div>}
          {buttons[step.key].length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {buttons[step.key].map(({ label, onClick }) => (
                <GuardedButton key={label} locked={locked} type="button" size="sm" variant="outline" className={cn(WRAP, 'text-foreground')} onClick={onClick}>
                  {label}
                </GuardedButton>
              ))}
            </div>
          )}
          {!!undo[step.key]?.length && (
            <div className="flex flex-col items-start">
              {undo[step.key]!.map(({ label, onClick }) => (
                <GuardedButton key={label} locked={locked} type="button" size="sm" variant="link" className={cn(WRAP, 'px-0')} onClick={onClick}>
                  {label}
                </GuardedButton>
              ))}
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}
