import { Link } from '@tanstack/react-router'
import type { ComponentProps, ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { canCancelContinue, canContinue } from '@/lib/student-form'
import { type RecordStep, type SyaratLine, WISUDA_ACTION_LABELS, type WisudaAction, recordSteps, wisudaActions } from '@/lib/student-record'
import { cn } from '@/lib/utils'
import type { Student } from './student-table'

export type StepActions = { onEditStatus?: () => void; onMulai: () => void; onUpload: () => void; onUndoLulus: () => void; onContinue: () => void; onCancelContinue: () => void; onAlumni: () => void; onWisuda: (action: WisudaAction) => void }
type Btn = { label: string; onClick: () => void }
// At md with the sidebar open a card is about 150px wide, so a long label wraps instead of spilling out.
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

// A running magang is a neutral dot, not a tick: it counts once the laporan is in (spec §5.5)
const LOOK: Record<SyaratLine['mark'], { mark: string; tone: string; sr: string }> = {
  done: { mark: '✓', tone: 'text-green-700 dark:text-green-400', sr: ' (terpenuhi)' },
  todo: { mark: '○', tone: 'text-amber-700 dark:text-amber-400', sr: ' (belum)' },
  running: { mark: '●', tone: 'text-muted-foreground', sr: ' (sedang berjalan)' },
}

// `act`: the line's own action, a link that does it (not a pointer to another card)
function Syarat({ item, act, locked }: { item: SyaratLine; act?: Btn; locked: boolean }) {
  // An unmet Biaya kuliah is a cross with its sisa; ○ is for steps that have not started
  const { mark, tone, sr } = item.key === 'biaya_kuliah' && item.mark === 'todo' ? { mark: '✗', tone: 'font-medium text-destructive', sr: ' (belum)' } : LOOK[item.mark]
  return (
    <li className={tone}>
      <span aria-hidden>{mark}</span> {item.text}
      <span className="sr-only">{sr}</span>
      {act && (
        <>
          {' · '}
          <GuardedButton locked={locked} type="button" variant="link" className="h-auto p-0 align-baseline text-inherit" onClick={act.onClick}>
            {act.label}
          </GuardedButton>
        </>
      )}
    </li>
  )
}

// Perkuliahan, Wisuda and Alumni side by side, each with the actions that fit where the student is
export function RecordSteps({ student: s, actions, locked }: { student: Student; actions: StepActions; locked: boolean }) {
  const g = s.graduation
  const links: Partial<Record<RecordStep['key'], ReactNode>> = {
    perkuliahan: s.magang.laporan && (
      <a href={s.magang.laporan.url} target="_blank" rel="noreferrer" className="underline">
        Buka laporan di Drive
      </a>
    ),
    wisuda: g && g.word !== 'batal' && (
      <Link to="/manajemen/wisuda" search={{}} className="underline">
        Buka di halaman Wisuda
      </Link>
    ),
  }
  // Urungkan only while nothing downstream has happened: not in a gelombang's result, fee unpaid, no Status alumni, no later program
  const cancellable = s.status === 'lulus' && !!g && ['belum_bayar', 'belum_lunas', 'menunggu'].includes(g.word) && !g.feePaid && !s.alumni && !s.hasLaterProgram
  const only = (list: (Btn | false | null | undefined)[]) => list.filter((b): b is Btn => !!b)
  const buttons: Record<RecordStep['key'], Btn[]> = {
    perkuliahan: only([
      // The laporan itself is given on the Magang card; here only a file replaced for a graduate (the wrong PDF, or one lost in Drive).
      // Not for Batal wisuda, where Ikutkan wisuda lagi brings the student back.
      g && g.word !== 'batal' && { label: 'Ganti laporan', onClick: actions.onUpload },
      s.status !== 'lulus' && s.status !== 'naik_program' && actions.onEditStatus && { label: 'Ubah status perkuliahan', onClick: actions.onEditStatus },
      canContinue(s) && { label: 'Lanjut program', onClick: actions.onContinue },
    ]),
    wisuda: g ? wisudaActions(g).map((a) => ({ label: WISUDA_ACTION_LABELS[a], onClick: () => actions.onWisuda(a) })) : [],
    alumni: s.status === 'lulus' ? [{ label: 'Ubah status alumni', onClick: actions.onAlumni }] : [],
  }
  // The action each unmet Syarat line points to
  const syaratAct = (item: SyaratLine): Btn | undefined => {
    if (item.mark === 'done' || item.mark === 'running') return undefined
    if (item.key === 'magang' && s.status === 'in_house') return { label: 'Mulai magang', onClick: actions.onMulai }
    if (item.key === 'laporan' && (s.status === 'training' || s.magang.state === 'menunggu_laporan')) return { label: 'Unggah laporan akhir', onClick: actions.onUpload }
    return undefined
  }
  // Undo actions are quiet links; their confirm dialog keeps the red button
  const undo: Partial<Record<RecordStep['key'], Btn[]>> = {
    perkuliahan: only([
      canCancelContinue(s) && { label: 'Urungkan lanjut program…', onClick: actions.onCancelContinue },
      cancellable && { label: g.lulusVia === 'luluskan' ? 'Urungkan lulus…' : 'Urungkan unggah laporan…', onClick: actions.onUndoLulus },
    ]),
  }

  return (
    <ol className="grid gap-3 md:grid-cols-3">
      {recordSteps(s).map((step) => (
        <li key={step.key} className={cn('flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-sm', !step.started && 'bg-muted/50 text-muted-foreground')}>
          <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{step.title}</h2>
          {step.status && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${step.tone}`}>
                {step.key === 'wisuda' && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
                {step.status}
              </span>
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
              <div className="text-muted-foreground">{step.key === 'wisuda' ? 'Syarat wisuda:' : 'Syarat lulus:'}</div>
              <ul>
                {step.checklist.map((c) => (
                  <Syarat key={c.key} item={c} locked={locked} act={step.key === 'perkuliahan' ? syaratAct(c) : undefined} />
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
