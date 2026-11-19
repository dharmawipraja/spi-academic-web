import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'

/** Asks for the reason before Tidak ikut or Batal wisuda; the reason is required. The confirm button names the action (`confirmLabel`). */
export function ReasonDialog({ title, description, confirmLabel, placeholder = 'Contoh: sudah bekerja di luar daerah', pending, onSubmit, onClose }: { title: string; description: string; confirmLabel: string; placeholder?: string; pending: boolean; onSubmit: (reason: string) => void; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string>()
  const field = useRef<HTMLTextAreaElement>(null)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!reason.trim()) {
      setError('Tulis alasannya dulu.')
      field.current?.focus()
      return
    }
    onSubmit(reason.trim())
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate>
          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="reason">Alasan</FieldLabel>
            <textarea
              id="reason"
              ref={field}
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- focus moves into the just-opened dialog anyway; this picks the one field to type in
              autoFocus
              value={reason}
              maxLength={300}
              onChange={(e) => {
                setReason(e.target.value)
                setError(undefined)
              }}
              aria-invalid={!!error}
              placeholder={placeholder}
              className="min-h-20 w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive"
            />
            <FieldError errors={error ? [{ message: error }] : []} />
          </Field>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={pending}>
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
