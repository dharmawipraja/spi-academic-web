import { Fragment, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { type FieldValues, FormProvider, type SubmitHandler, type UseFormReturn } from 'react-hook-form'
import type { DetailSection } from '@/components/detail-sections'
import { DiscardDialog } from '@/components/unsaved-changes'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { cn } from '@/lib/utils'
import { GuardedButton } from './record-steps'
import type { Student } from './student-table'

// What the page gives each card: only one card is open at a time, and the page asks before leaving one with changes
export type CardProps = { student: Student; editing: boolean; locked: boolean; onEdit: () => void; onDone: () => void; onDirty: (dirty: boolean) => void }

export function Shell({ title, scope, editing, header, children }: { title: string; scope?: string; editing?: boolean; header?: ReactNode; children: ReactNode }) {
  const heading = useId()
  return (
    <section className={cn('flex flex-col gap-3 rounded-lg border p-4', editing && 'border-primary')} aria-labelledby={heading}>
      {/* Ubah stays top right; a long scope tag wraps under the title instead */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={heading} className="font-medium">
            {title}
          </h2>
          {scope && <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{scope}</span>}
        </div>
        {header}
      </div>
      {children}
    </section>
  )
}

// A card read-only, with an Ubah named after it so two of them are never confused
export function SectionCard({ title, editLabel, scope, locked, onEdit, children }: { title: string; editLabel: string; scope?: string; locked: boolean; onEdit: () => void; children: ReactNode }) {
  const ubah = (
    <GuardedButton locked={locked} type="button" size="sm" variant="outline" className="shrink-0" aria-label={editLabel} onClick={onEdit}>
      Ubah
    </GuardedButton>
  )
  return (
    <Shell title={title} scope={scope} header={ubah}>
      {children}
    </Shell>
  )
}

export function Rows({ rows }: { rows: DetailSection['rows'] }) {
  return (
    <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
      {rows.map(({ label, value }) => (
        <Fragment key={label}>
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 wrap-break-word">{value}</dd>
        </Fragment>
      ))}
    </dl>
  )
}

// The same card as a form with only its fields
export function CardForm<T extends FieldValues, V extends FieldValues>({ title, scope, form, submitLabel, pending, error, onSubmit, onCancel, onDirty, children }: {
  title: string
  scope?: string
  form: UseFormReturn<T, unknown, V>
  submitLabel: string
  pending: boolean
  error?: string
  onSubmit: SubmitHandler<V>
  onCancel: () => void
  onDirty: (dirty: boolean) => void
  children: ReactNode
}) {
  const ref = useRef<HTMLFormElement>(null)
  const [asking, setAsking] = useState(false)
  // Read during render, so the form keeps it up to date
  const { isDirty } = form.formState
  useEffect(() => onDirty(isDirty), [isDirty, onDirty])
  // Ubah unmounted the button that had focus: start at the first field that can be changed (a locked select is a disabled button)
  useEffect(() => ref.current?.querySelector<HTMLElement>(':is(input, button):enabled')?.focus(), [])
  return (
    <Shell title={title} scope={scope} editing>
      <FormProvider {...form}>
        <form ref={ref} noValidate className="flex flex-col gap-4" onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup>{children}</FieldGroup>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" disabled={pending} onClick={() => (isDirty ? setAsking(true) : onCancel())}>
              Batal
            </Button>
            <Button type="submit" disabled={pending}>
              {submitLabel}
            </Button>
          </div>
        </form>
      </FormProvider>
      {asking && <DiscardDialog onConfirm={onCancel} onClose={() => setAsking(false)} />}
    </Shell>
  )
}
