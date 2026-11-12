import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { type AlumniFormInput, type AlumniFormValues, alumniBody, alumniFormSchema } from '@/lib/alumni-form'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { joinNames, todayWita } from '@/lib/format'
import { ALUMNI_STATUSES, ALUMNI_STATUS_LABELS } from '@/lib/labels'
import type { Student } from './student-table'

// With `student` it edits that one student, starting from their current values; otherwise it is the bulk form for `count` students.
export function AlumniDialog({ target, count, student, onDone, onClose }: { target: components['schemas']['AlumniStatusBody']['target']; count?: number; student?: Student; onDone: () => void; onClose: () => void }) {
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
      toast.success(`Status alumni ${changed} mahasiswa disimpan${lewati}`)
      qc.invalidateQueries({ queryKey: ['students'] })
      onDone()
    },
    onError: (e) => toast.error(e.message),
  })
  // For a status set by a wrong click. Refused once the student's gelombang has closed; the NIMs say who.
  const clear = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/students/alumni-status', { body: { target, alumniStatus: null, workplace: null, since: null } })),
    onSuccess: ({ changed }) => {
      toast.success(student ? `Status alumni ${student.name} dihapus` : `Status alumni ${changed} mahasiswa dihapus`)
      qc.invalidateQueries({ queryKey: ['students'] })
      onDone()
    },
    onError: (e) => {
      const nims = e instanceof ApiError ? (e.details as { nims?: string[] } | undefined)?.nims : undefined
      toast.error(!student && nims?.length ? `${e.message}: ${nims.join(', ')}` : e.message)
    },
  })
  const busy = save.isPending || clear.isPending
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
                      <Button key={s} type="button" size="sm" variant={field.value === s ? 'default' : 'outline'} aria-pressed={field.value === s} onClick={() => field.onChange(s)}>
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
                    <Input {...field} id="workplace" autoFocus aria-invalid={fieldState.invalid} />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            )}
            <Controller
              name="since"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="since">Sejak</FieldLabel>
                  <Input {...field} id="since" type="date" aria-invalid={fieldState.invalid} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </FieldGroup>
        </form>
        <DialogFooter>
          {(!student || student.alumni) && (
            <Button type="button" variant="ghost" className="text-destructive sm:mr-auto" disabled={busy} onClick={() => clear.mutate()}>
              Hapus status alumni
            </Button>
          )}
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="alumni-form" disabled={busy}>
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
