import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useCohorts, useJurusan } from '@/features/master/lookups'
import { ApiError, api, unwrap } from '@/lib/api/client'
import { currentYearWita } from '@/lib/format'
import { LEVELS, LEVEL_LABELS } from '@/lib/labels'
import { type ContinueFormInput, type ContinueFormValues, INTAKE_YEARS, NO_COHORT, continueFormSchema } from '@/lib/student-form'
import { SelectField } from './select-field'
import type { Student } from './student-table'

// Lanjut program: a Lulus student starts the next program. The person keeps the account and the NIM; the new program
// becomes a second row in the list, In house from today, and the finished one stays as it is.
export function ContinueProgramDialog({ student, onDone, onClose }: { student: Student; onDone: () => void; onClose: () => void }) {
  const qc = useQueryClient()
  const jurusan = useJurusan()
  const form = useForm<ContinueFormInput, unknown, ContinueFormValues>({
    resolver: zodResolver(continueFormSchema),
    defaultValues: { level: '', jurusanId: student.jurusan.id, intakeYear: String(currentYearWita()), angkatan: '', cohortId: NO_COHORT },
  })
  const [level, jurusanId, year] = useWatch({ control: form.control, name: ['level', 'jurusanId', 'intakeYear'] })
  const ready = Boolean(jurusanId && level && year)
  const cohorts = useCohorts(ready ? { jurusanId, level: level as ContinueFormValues['level'] } : undefined)
  const cohortOptions = ready ? (cohorts.data?.items.filter((c) => c.intakeYear === Number(year)) ?? []) : []
  // A kelas only fits one jurusan, program and tahun masuk, so changing those clears it
  const clearCohort = () => form.setValue('cohortId', NO_COHORT)
  const save = useMutation({
    mutationFn: async (v: ContinueFormValues) =>
      unwrap(
        await api.POST('/api/students/{id}/continue', {
          params: { path: { id: student.id } },
          body: { level: v.level, jurusanId: v.jurusanId, intakeYear: Number(v.intakeYear), angkatan: v.angkatan ? Number(v.angkatan) : null, cohortId: v.cohortId === NO_COHORT ? null : v.cohortId },
        }),
      ),
    onSuccess: (next) => {
      toast.success(`${next.name} lanjut ke ${LEVEL_LABELS[next.level]} ${next.jurusan.code}. Data barunya ada di daftar, dengan NIM yang sama.`)
      qc.invalidateQueries({ queryKey: ['students'] })
      onDone()
    },
    onError: (e) => {
      const field = e instanceof ApiError ? ({ SAME_PROGRAM: 'level', COHORT_MISMATCH: 'cohortId' } as const)[e.code] : undefined
      if (field) form.setError(field, { message: e.message })
      else toast.error(e.message)
    },
  })
  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Lanjut program</DialogTitle>
          <DialogDescription>
            {student.name} · {student.nim}. NIM dan akunnya tetap. Data {LEVEL_LABELS[student.level]} {student.jurusan.code} yang sudah Lulus tidak berubah.
          </DialogDescription>
        </DialogHeader>
        <form id="continue-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <div className="grid grid-cols-2 gap-4">
              <SelectField control={form.control} name="level" label="Program" options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] }))} onChange={clearCohort} />
              <SelectField control={form.control} name="jurusanId" label="Jurusan" options={(jurusan.data?.items ?? []).map((j) => ({ value: j.id, label: `${j.code} - ${j.name}` }))} onChange={clearCohort} placeholder="Pilih jurusan" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <SelectField control={form.control} name="intakeYear" label="Tahun masuk" options={INTAKE_YEARS.map((y) => ({ value: String(y), label: String(y) }))} onChange={clearCohort} />
              <Controller
                name="angkatan"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="angkatan">Angkatan</FieldLabel>
                    <Input {...field} id="angkatan" inputMode="numeric" aria-invalid={fieldState.invalid} />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            </div>
            <SelectField control={form.control} name="cohortId" label="Kelas" options={[{ value: NO_COHORT, label: 'Tanpa kelas' }, ...cohortOptions.map((c) => ({ value: c.id, label: c.name }))]} disabled={!ready} />
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="continue-form" disabled={save.isPending}>
            Lanjut program
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
