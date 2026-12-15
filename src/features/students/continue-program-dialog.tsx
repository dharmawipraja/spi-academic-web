import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useCohorts } from '@/features/cohorts/use-cohorts'
import { ApiError, api, unwrap } from '@/lib/api/client'
import { currentYearWita } from '@/lib/format'
import { INTAKE_WAVE_LABELS, INTAKE_WAVES, LEVEL_LABELS } from '@/lib/labels'
import { type ContinueFormInput, type ContinueFormValues, INTAKE_YEARS, NO_COHORT, continueFormSchema, levelsAbove } from '@/lib/student-form'
import { refreshStudentViews } from '@/lib/student-views'
import { SelectField } from '@/components/select-field'
import type { Student } from './student-table'

// Lanjut program: a student starts the next program, before or after Lulus. The person keeps the account, the NIM and
// the payment account; the new program is a second row in the list, In house from today.
// The earlier one stays as it is when Lulus, otherwise it closes as Naik program.
export function ContinueProgramDialog({ student, onDone, onClose }: { student: Student; onDone: (next: Student) => void; onClose: () => void }) {
  const qc = useQueryClient()
  const form = useForm<ContinueFormInput, unknown, ContinueFormValues>({
    resolver: zodResolver(continueFormSchema),
    defaultValues: { level: '', jurusanId: student.jurusan.id, intakeYear: String(student.intakeYear || currentYearWita()), intakeWave: student.intakeWave, angkatan: student.angkatan ? String(student.angkatan) : '', cohortId: student.cohort?.id ?? student.leftCohort?.id ?? NO_COHORT },
  })
  const [level, jurusanId, year, wave] = useWatch({ control: form.control, name: ['level', 'jurusanId', 'intakeYear', 'intakeWave'] })
  const ready = Boolean(jurusanId && level && year)
  // A kelas mixes programs (SPI, 2026-11-27): by default the student stays in their kelas, with its tahun masuk
  const cohorts = useCohorts({ jurusanId })
  const cohortOptions = cohorts.data?.items.filter((c) => c.intakeYear === Number(year) && c.intakeWave === wave) ?? []
  // A kelas only fits one jurusan, tahun masuk and gelombang masuk, so changing those clears it
  const clearCohort = () => form.setValue('cohortId', NO_COHORT)
  const save = useMutation({
    mutationFn: async (v: ContinueFormValues) =>
      unwrap(
        await api.POST('/api/students/{id}/continue', {
          params: { path: { id: student.id } },
          body: {
            level: v.level,
            jurusanId: v.jurusanId,
            intakeYear: Number(v.intakeYear),
            intakeWave: v.intakeWave,
            angkatan: Number(v.angkatan),
            cohortId: v.cohortId === NO_COHORT ? null : v.cohortId,
          },
        }),
      ),
    onSuccess: (next) => {
      const to = `${LEVEL_LABELS[next.level]} ${next.jurusan.code}`
      toast.success(
        student.status === 'lulus'
          ? `${next.name} lanjut ke ${to}. Data barunya ada di daftar, dengan NIM yang sama.`
          : `${next.name} naik ke ${to}. Data ${LEVEL_LABELS[student.level]} ditutup sebagai Naik program.`,
      )
      refreshStudentViews(qc)
      onDone(next)
    },
    onError: (e) => {
      const field = e instanceof ApiError ? ({ PROGRAM_ORDER: 'level', COHORT_MISMATCH: 'cohortId' } as const)[e.code] : undefined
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
            {student.name} · {student.nim}. NIM dan akunnya tetap. {student.status === 'lulus' ? `Data ${LEVEL_LABELS[student.level]} ${student.jurusan.code} yang sudah Lulus tidak berubah.` : `Data ${LEVEL_LABELS[student.level]} ${student.jurusan.code} ditutup sebagai Naik program. Kelas kuliahnya semester ini tetap di daftar nilai dan masih bisa dinilai: di kelas yang sama ditandai lanjut ke ${level ? LEVEL_LABELS[level as keyof typeof LEVEL_LABELS] : 'program yang baru'}, di kelas lain ditandai berhenti ikut. Program yang baru ikut kelas kuliah di kelas yang dipilih.`}
          </DialogDescription>
        </DialogHeader>
        <form id="continue-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <div className="grid grid-cols-2 gap-4">
              <SelectField control={form.control} name="level" label="Program" options={levelsAbove(student.level).map((l) => ({ value: l, label: LEVEL_LABELS[l] }))} />
              <Field>
                <FieldLabel>Jurusan</FieldLabel>
                <p className="flex h-9 items-center text-sm">{student.jurusan.code} - {student.jurusan.name}</p>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <SelectField control={form.control} name="intakeYear" label="Tahun masuk" options={INTAKE_YEARS.map((y) => ({ value: String(y), label: String(y) }))} onChange={clearCohort} />
              <SelectField control={form.control} name="intakeWave" label="Gelombang masuk" options={INTAKE_WAVES.map((w) => ({ value: w, label: INTAKE_WAVE_LABELS[w] }))} onChange={clearCohort} />
              <Controller
                name="angkatan"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="angkatan">
                      Angkatan<span aria-hidden className="text-destructive"> *</span>
                    </FieldLabel>
                    <Input {...field} id="angkatan" inputMode="numeric" aria-required aria-invalid={fieldState.invalid} />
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
