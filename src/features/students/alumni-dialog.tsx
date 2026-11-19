import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { type AlumniFormInput, type AlumniFormValues, alumniBody, alumniFormSchema } from '@/lib/alumni-form'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { joinNames, todayWita } from '@/lib/format'
import { ALUMNI_STATUSES, ALUMNI_STATUS_LABELS } from '@/lib/labels'
import { refreshStudentViews } from '@/lib/student-views'
import type { Student } from './student-table'

// With `student` it edits that one student, starting from their current values; otherwise it is the bulk form for `count` students.
export function AlumniDialog({ target, count, notLulus = 0, student, onDone, onClose }: { target: components['schemas']['AlumniStatusBody']['target']; count?: number; notLulus?: number; student?: Student; onDone: () => void; onClose: () => void }) {
  const qc = useQueryClient()
  const form = useForm<AlumniFormInput, unknown, AlumniFormValues>({
    resolver: zodResolver(alumniFormSchema),
    defaultValues: {
      alumniStatus: student?.alumni?.status ?? 'alumni',
      workplace: student?.alumni?.workplace ?? '',
      since: student?.alumni?.since ?? todayWita(),
    },
  })
  const status = useWatch({ control: form.control, name: 'alumniStatus' })
  const save = useMutation({
    mutationFn: async (v: AlumniFormValues) => unwrap(await api.POST('/api/students/alumni-status', { body: alumniBody(v, target) })),
    onSuccess: ({ changed, skipped }) => {
      const lewati = skipped.length > 0 ? ` · ${skipped.length} dilewati karena belum Lulus: ${joinNames(skipped.map((k) => k.name))}` : ''
      // One student is saved, skipped (no longer Lulus, say after a Urungkan lulus elsewhere) or already had these values
      if (!student) toast.success(`Status alumni ${changed} mahasiswa disimpan${lewati}`)
      else if (changed) toast.success(`Status alumni ${student.name} disimpan`)
      else if (skipped.length) toast.error(`Status alumni ${student.name} tidak disimpan: mahasiswa ini tidak berstatus Lulus`)
      else toast.info(`Status alumni ${student.name} tidak berubah`)
      refreshStudentViews(qc)
      onDone()
    },
    onError: (e) => toast.error(e.message),
  })
  // For a status set by a wrong click. Refused once the student's gelombang has closed; the NIMs say who.
  const clear = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/students/alumni-status', { body: { target, alumniStatus: null, workplace: null, since: null } })),
    onSuccess: ({ changed }) => {
      toast.success(student ? `Status alumni ${student.name} dihapus` : `Status alumni ${changed} mahasiswa dihapus`)
      refreshStudentViews(qc)
      onDone()
    },
    onError: (e) => {
      const nims = e instanceof ApiError ? (e.details as { nims?: string[] } | undefined)?.nims : undefined
      toast.error(!student && nims?.length ? `${e.message}: ${nims.join(', ')}` : e.message)
    },
  })
  const [confirming, setConfirming] = useState(false)
  // A graduate of a closed gelombang keeps the status: the API always refuses, so the button is not offered
  const locked = student?.graduation?.word === 'sudah_diwisuda'
  const busy = save.isPending || clear.isPending
  const skipping = !student && notLulus > 0
  const allSkipped = skipping && notLulus >= (count ?? 0)
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ubah status alumni</DialogTitle>
          <DialogDescription>{student ? `${student.name} · ${student.nim}` : `${count ?? 0} mahasiswa dipilih`}</DialogDescription>
        </DialogHeader>
        <form id="alumni-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <Controller
              name="alumniStatus"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel id="alumni-status-label">Status alumni</FieldLabel>
                  <div role="group" aria-labelledby="alumni-status-label" className="flex gap-2">
                    {ALUMNI_STATUSES.map((s) => (
                      <Button key={s} type="button" size="sm" variant={field.value === s ? 'default' : 'outline'} aria-pressed={field.value === s} onClick={() => {
                        field.onChange(s)
                        // A new status begins today; the student's own one keeps its day
                        form.setValue('since', (student?.alumni?.status === s ? student.alumni.since : null) ?? todayWita())
                      }}>
                        {ALUMNI_STATUS_LABELS[s]}
                      </Button>
                    ))}
                  </div>
                </Field>
              )}
            />
            {status !== 'alumni' && (
              <Controller
                name="workplace"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="workplace">Tempat kerja</FieldLabel>
                    {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- shown on picking Landbase or Onboard, inside an open dialog: the field to type next */}
                    <Input {...field} id="workplace" autoFocus aria-invalid={fieldState.invalid} />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            )}
            {!student && (
              // The bulk form writes the same values on everyone ticked, also over a Landbase or Onboard already set
              <p className="text-sm text-muted-foreground">Status alumni, tempat kerja dan tanggal yang sudah ada pada mahasiswa yang dipilih akan diganti dengan isian ini.</p>
            )}
            {skipping && (
              <p id="alumni-skipped" className="text-sm text-muted-foreground">
                {notLulus} dari {count} yang dipilih belum Lulus dan akan dilewati
              </p>
            )}
            <Controller
              name="since"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="since">Sejak</FieldLabel>
                  <Input {...field} id="since" type="date" min="2000-01-01" max={todayWita()} aria-invalid={fieldState.invalid} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </FieldGroup>
        </form>
        <DialogFooter>
          {(student ? student.alumni && !locked : true) && (
            <Button type="button" variant="ghost" className="text-destructive sm:mr-auto" disabled={busy || allSkipped} aria-describedby={allSkipped ? 'alumni-skipped' : undefined} onClick={() => setConfirming(true)}>
              Hapus status alumni
            </Button>
          )}
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="alumni-form" disabled={busy || allSkipped} aria-describedby={allSkipped ? 'alumni-skipped' : undefined}>
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
      {confirming && (
        <ConfirmDialog
          title="Hapus status alumni?"
          description={`Status alumni, tempat kerja dan tanggalnya dihapus untuk ${student ? student.name : `${count ?? 0} mahasiswa yang dipilih`}. Mahasiswa yang gelombang wisudanya sudah ditutup tidak bisa dihapus.`}
          confirmLabel="Hapus status alumni"
          pending={clear.isPending}
          onConfirm={() => clear.mutate(undefined, { onSettled: () => setConfirming(false) })}
          onClose={() => setConfirming(false)}
        />
      )}
    </Dialog>
  )
}
