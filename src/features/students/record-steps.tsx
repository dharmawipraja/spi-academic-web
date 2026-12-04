import { Link } from '@tanstack/react-router'
import type { ComponentProps, ReactNode } from 'react'
import { FileDownload } from '@/components/file-download'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { type Act, type EntryAction, recordActions } from '@/lib/entry-actions'
import { type RecordStep, type SyaratLine, recordSteps } from '@/lib/student-record'
import { cn } from '@/lib/utils'
import type { Student } from './student-table'
import { useCanChange } from '@/hooks/use-can-change'

type Btn = { label: string; onClick: () => void }
// At md with the sidebar open a card is about 150px wide, so a long label wraps instead of spilling out.
// Outline buttons also set their text colour, or a not-started (muted) card would make them look disabled.
const WRAP = 'h-auto min-h-7 max-w-full py-1 whitespace-normal text-left'

// While another card is being edited. aria-disabled, not disabled: a disabled button gets no hover or focus, so the reason would never show
// Pimpinan only reads the page, so it gets none of these
export function GuardedButton({ locked, onClick, className, ...props }: ComponentProps<typeof Button> & { locked: boolean }) {
  const canEdit = useCanChange()
  if (!canEdit) return null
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
        <TooltipContent>Selesaikan atau tutup perubahan dulu</TooltipContent>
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
  // Pimpinan gets no action, so no separator before one
  const canEdit = useCanChange()
  // An unmet Biaya kuliah is a cross with its sisa; ○ is for steps that have not started
  const { mark, tone, sr } = item.key === 'biaya_kuliah' && item.mark === 'todo' ? { mark: '✗', tone: 'font-medium text-destructive', sr: ' (belum)' } : LOOK[item.mark]
  return (
    <li className={tone}>
      <span aria-hidden>{mark}</span> {item.text}
      <span className="sr-only">{sr}</span>
      {act && canEdit && (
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

// Perkuliahan, Wisuda and Alumni side by side, each with the actions that fit where the student is (`recordActions`)
export function RecordSteps({ student: s, onAction, locked }: { student: Student; onAction: (a: EntryAction) => void; locked: boolean }) {
  const g = s.graduation
  const canEdit = useCanChange()
  const links: Partial<Record<RecordStep['key'], ReactNode>> = {
    perkuliahan: s.magang.laporan && (
      <FileDownload label="Unduh laporan akhir" fallbackName="laporan.pdf" load={() => api.GET('/api/students/{id}/laporan', { params: { path: { id: s.id } }, parseAs: 'blob' })} />
    ),
    wisuda: canEdit && g && g.word !== 'batal' && (
      <Link to="/manajemen/wisuda" search={{}} className="underline">
        Buka di halaman Wisuda
      </Link>
    ),
  }
  const acts = recordActions(s)
  const btn = (a: Act): Btn => ({ label: a.label, onClick: () => onAction(a.action) })
  // The action an unmet Syarat line links to
  const syaratAct = (item: SyaratLine): Btn | undefined => {
    // Isi nilai stays offered while back from magang, so it links only from a nilai still missing or failed
    const nilai = (item.key === 'nilai_magang' || item.key === 'nilai_ujian_laporan' || item.key === 'nilai_tugas_akhir') && item.mark !== 'done'
    const a = item.key === 'magang' || item.key === 'laporan' ? acts.syarat[item.key] : item.key === 'tugas_akhir' ? acts.syarat.tugasAkhir : nilai ? acts.syarat.nilai : undefined
    return a && btn(a)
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
          {acts[step.key].main.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {acts[step.key].main.map(btn).map(({ label, onClick }) => (
                <GuardedButton key={label} locked={locked} type="button" size="sm" variant="outline" className={cn(WRAP, 'text-foreground')} onClick={onClick}>
                  {label}
                </GuardedButton>
              ))}
            </div>
          )}
          {/* Undo actions are quiet links; their confirm dialog keeps the red button */}
          {acts[step.key].undo.length > 0 && (
            <div className="flex flex-col items-start">
              {acts[step.key].undo.map(btn).map(({ label, onClick }) => (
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
