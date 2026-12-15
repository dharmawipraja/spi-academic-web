import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { MIN_DAY, todayWita } from '@/lib/format'
import { endMeetingsWarning, pastMeetingsWarning, termDatesError } from '@/lib/semester-setup'

type Term = components['schemas']['Term']

export function DatesDialog({ term, onClose }: { term: Term; onClose: () => void }) {
  const qc = useQueryClient()
  const [startsOn, setStartsOn] = useState(term.startsOn ?? '')
  const [endsOn, setEndsOn] = useState(term.endsOn ?? '')
  const [error, setError] = useState<string>()
  const save = useMutation({
    mutationFn: async () => unwrap(await api.PATCH('/api/terms/{id}', { params: { path: { id: term.id } }, body: { startsOn, endsOn } })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['terms'] })
      // New dates add or drop meetings of every class
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
      onClose()
    },
    // TERM_DATES and TERM_CLOSED come back in Indonesian; show them under the form
    onError: (e) => setError(e.message),
  })
  const warnings = [pastMeetingsWarning(term, startsOn, todayWita()), endMeetingsWarning(term, endsOn)].filter((w) => w !== null)
  const submit = () => {
    if (!startsOn || !endsOn) return setError('Tanggal mulai dan selesai wajib diisi')
    const order = termDatesError(startsOn, endsOn)
    if (order) return setError(order)
    setError(undefined)
    save.mutate()
  }
  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tanggal {term.name}</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); submit() }} noValidate>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="startsOn">Tanggal mulai</FieldLabel>
                <Input id="startsOn" type="date" min={MIN_DAY} value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
              </Field>
              <Field>
                <FieldLabel htmlFor="endsOn">Tanggal selesai</FieldLabel>
                <Input id="endsOn" type="date" min={MIN_DAY} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
              </Field>
            </div>
            {warnings.map((w) => <p key={w} role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">{w}</p>)}
            {error && <FieldError>{error}</FieldError>}
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Batal</Button>
            <Button type="submit" disabled={save.isPending}>Simpan</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
