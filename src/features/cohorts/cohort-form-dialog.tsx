import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useJurusan } from '@/features/master/lookups'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { currentYearWita } from '@/lib/format'
import { LEVEL_LABELS, LEVEL_SEMESTERS, LEVELS } from '@/lib/labels'

export type Cohort = components['schemas']['Cohort']

const schema = z.object({
  jurusanId: z.string().min(1, 'Jurusan wajib dipilih'),
  level: z.enum(LEVELS),
  intakeYear: z.coerce.number().int('Tahun masuk harus bilangan bulat').min(2000, 'Tahun masuk tidak valid').max(2100, 'Tahun masuk tidak valid'),
  label: z.string().trim().min(1, 'Kelas wajib diisi'),
  currentSemester: z.coerce.number().int().min(1),
})
type Values = z.input<typeof schema>

// Creates a cohort when `cohort` is absent; editing only changes label and semester.
export function CohortFormDialog({ cohort, onClose }: { cohort?: Cohort; onClose: () => void }) {
  const qc = useQueryClient()
  const jurusan = useJurusan()
  const save = useMutation({
    mutationFn: async (v: z.output<typeof schema>) =>
      cohort
        ? unwrap(
            await api.PATCH('/api/cohorts/{id}', {
              params: { path: { id: cohort.id } },
              // Once the kelas has kelas kuliah its semester follows them (the API refuses a change)
              body: cohort.hasClasses ? { label: v.label } : { label: v.label, currentSemester: v.currentSemester },
            }),
          )
        : unwrap(await api.POST('/api/cohorts', { body: v })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cohorts'] })
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const form = useForm<Values, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      jurusanId: cohort?.jurusan.id ?? '',
      level: cohort?.level ?? 'd2',
      intakeYear: cohort?.intakeYear ?? currentYearWita(),
      label: cohort?.label ?? '',
      currentSemester: cohort?.currentSemester ?? 1,
    },
  })
  const level = useWatch({ control: form.control, name: 'level' })
  const semesters = Array.from({ length: LEVEL_SEMESTERS[level] }, (_, i) => i + 1)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{cohort ? 'Ubah Kelas' : 'Tambah Kelas'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {!cohort && (
              <>
                <Controller
                  name="jurusanId"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="jurusanId">Jurusan</FieldLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="jurusanId" aria-invalid={fieldState.invalid}>
                          <SelectValue placeholder="Pilih jurusan" />
                        </SelectTrigger>
                        <SelectContent>
                          {jurusan.data?.items.map((j) => (
                            <SelectItem key={j.id} value={j.id}>
                              {j.code} - {j.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {jurusan.data?.items.length === 0 && <p className="text-sm text-muted-foreground">Belum ada jurusan. Tambahkan dulu di halaman Jurusan.</p>}
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
                <Controller
                  name="level"
                  control={form.control}
                  render={({ field }) => (
                    <Field>
                      <FieldLabel htmlFor="level">Program</FieldLabel>
                      <Select
                        value={field.value}
                        onValueChange={(v) => {
                          field.onChange(v)
                          form.setValue('currentSemester', 1)
                        }}
                      >
                        <SelectTrigger id="level">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {LEVELS.map((l) => (
                            <SelectItem key={l} value={l}>
                              {LEVEL_LABELS[l]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                />
                <Controller
                  name="intakeYear"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="intakeYear">Tahun masuk</FieldLabel>
                      <Input {...field} value={field.value as number} id="intakeYear" type="number" aria-invalid={fieldState.invalid} />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
              </>
            )}
            <Controller
              name="label"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="label">Kelas</FieldLabel>
                  <Input {...field} id="label" aria-invalid={fieldState.invalid} />
                  <FieldDescription>Huruf kelasnya, mis. A untuk FBS D2 2026 A</FieldDescription>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            {cohort?.hasClasses ? (
              <Field>
                <FieldLabel>Semester Berjalan</FieldLabel>
                <p className="text-sm">Semester ke-{cohort.currentSemester}</p>
                <FieldDescription>Kelas ini sudah punya kelas kuliah, jadi semesternya mengikuti kelas kuliah itu.</FieldDescription>
              </Field>
            ) : (
            <Controller
              name="currentSemester"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="currentSemester">Semester Berjalan</FieldLabel>
                  <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
                    <SelectTrigger id="currentSemester">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {semesters.map((s) => (
                        <SelectItem key={s} value={String(s)}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldDescription>Semester kelas ini sekarang. Setelah punya kelas kuliah, angka ini mengikuti kelas kuliahnya; semester magang tidak dihitung.</FieldDescription>
                </Field>
              )}
            />
            )}
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={save.isPending}>
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
