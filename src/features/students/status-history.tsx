import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { DateField } from '@/features/magang/magang-dialog'
import { api, unwrap } from '@/lib/api/client'
import { dateError, type StudentHistory } from '@/lib/magang'
import { periodLine } from '@/lib/student-record'
import { refreshStudentViews } from '@/lib/student-views'
import { GuardedButton } from './record-steps'
import { Shell } from './section-card'
import type { Student } from './student-table'

type Period = StudentHistory['periods'][number]

// Riwayat status: one line per period, newest first. Perbaiki only where the API says the day may move (a period a
// magang step began is fixed under Magang: one owner per date).
export function StatusHistory({ student, periods, locked }: { student: Pick<Student, 'id' | 'name'>; periods: Period[]; locked: boolean }) {
  const [fixing, setFixing] = useState<Period | null>(null)
  return (
    <Shell title="Riwayat status">
      <ul className="flex flex-col gap-1 text-sm">
        {periods.map((p) => (
          <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="min-w-0 wrap-break-word">{periodLine(p)}</span>
            {p.editable && (
              <GuardedButton locked={locked} type="button" size="sm" variant="link" className="h-auto px-0" aria-label={`Perbaiki ${periodLine(p)}`} onClick={() => setFixing(p)}>
                Perbaiki
              </GuardedButton>
            )}
          </li>
        ))}
      </ul>
      {fixing && <FixPeriodDialog student={student} period={fixing} onClose={() => setFixing(null)} />}
    </Shell>
  )
}

// Perbaiki a status day (and the reason of Cuti or Keluar). The API checks the neighbours and says which one is in the way.
function FixPeriodDialog({ student, period, onClose }: { student: Pick<Student, 'id' | 'name'>; period: Period; onClose: () => void }) {
  const qc = useQueryClient()
  const away = period.status === 'cuti' || period.status === 'keluar'
  const [startedOn, setStartedOn] = useState(period.startedOn ?? '')
  const [reason, setReason] = useState(period.reason ?? '')
  const [error, setError] = useState<string>()
  const body = {
    ...(startedOn !== (period.startedOn ?? '') && { startedOn }),
    ...(away && reason.trim() !== (period.reason ?? '') && { reason: reason.trim() }),
  }
  const changed = Object.keys(body).length > 0
  // The route always takes the day, so an unchanged one is sent along with a changed reason
  const bad = !startedOn || !!dateError(startedOn) || (away && !reason.trim())
  const save = useMutation({
    mutationFn: async () => unwrap(await api.PATCH('/api/students/{id}/periods/{periodId}', { params: { path: { id: student.id, periodId: period.id } }, body: { startedOn, ...(away && { reason: reason.trim() }) } })),
    onSuccess: () => {
      refreshStudentViews(qc)
      toast.success(`Riwayat status ${student.name} diperbaiki`)
      onClose()
    },
    onError: (e) => setError(e.message),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            setError(undefined)
            save.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>Perbaiki riwayat status</DialogTitle>
            <DialogDescription className="wrap-break-word">{periodLine(period)}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <DateField id="fix-period-since" label="Sejak" value={startedOn} unchangedBlank={!period.startedOn} note="Hanya boleh di antara tanggal status sebelum dan sesudahnya, dan tidak setelah hari ini." onChange={setStartedOn} />
            {away && (
              <Field>
                <FieldLabel htmlFor="fix-period-reason">Alasan</FieldLabel>
                <Input id="fix-period-reason" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
              </Field>
            )}
          </FieldGroup>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={!changed || bad || save.isPending}>
              Perbaiki riwayat status
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
