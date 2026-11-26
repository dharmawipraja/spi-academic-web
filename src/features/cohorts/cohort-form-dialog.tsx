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
import { INTAKE_WAVE_LABELS, INTAKE_WAVES, LEVEL_LABELS, LEVEL_SEMESTERS, LEVELS } from '@/lib/labels'

export type Cohort = components['schemas']['Cohort']

// The API's KelasCode rule (academic-api src/lib/fields.ts), so the form says what's wrong before saving
const KELAS_CODE = 'Kelas 1-12 karakter: huruf, angka, spasi atau tanda hubung, diawali huruf atau angka'
const schema = z.object({
  jurusanId: z.string().min(1, 'Jurusan wajib dipilih'),
  level: z.enum(LEVELS),
  intakeYear: z.coerce.number().int('Tahun masuk harus bilangan bulat').min(2000, 'Tahun masuk tidak valid').max(2100, 'Tahun masuk tidak valid'),
  intakeWave: z.enum(INTAKE_WAVES),
  label: z
    .string()
    .transform((v) => v.trim().replace(/\s+/g, ' ').toUpperCase())
    .pipe(z.string().min(1, 'Kelas wajib diisi').max(12, KELAS_CODE).regex(/^[A-Z0-9](?:[A-Z0-9-]| (?=[A-Z0-9-]))*$/, KELAS_CODE)),
  currentSemester: z.coerce.number().int().min(1),
})
type Values = z.input<typeof schema>

// Creates a cohort when `cohort` is absent; editing changes label, semester and, while it has no students, gelombang masuk.
export function CohortFormDialog({ cohort, onClose }: { cohort?: Cohort; onClose: () => void }) {
  const qc = useQueryClient()
  const jurusan = useJurusan()
  const save = useMutation({
    mutationFn: async (v: z.output<typeof schema>) =>
      cohort
        ? unwrap(
            await api.PATCH('/api/cohorts/{id}', {
              params: { path: { id: cohort.id } },
              // Once the kelas has mata kuliah its semester follows them (the API refuses a change)
              body: { label: v.label, ...(!cohort.hasClasses && { currentSemester: v.currentSemester }), ...(v.intakeWave !== cohort.intakeWave && { intakeWave: v.intakeWave }) },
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
      intakeWave: cohort?.intakeWave ?? 'reguler',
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
              name="intakeWave"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="intakeWave">Gelombang masuk</FieldLabel>
                  {/* Its students share its gelombang, so it changes only while the kelas is empty (the API refuses otherwise) */}
                  <Select value={field.value} onValueChange={field.onChange} disabled={!!cohort?.studentCount}>
                    <SelectTrigger id="intakeWave">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {INTAKE_WAVES.map((w) => (
                        <SelectItem key={w} value={w}>
                          {INTAKE_WAVE_LABELS[w]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldDescription>
                    {cohort?.studentCount ? 'Kelas ini sudah punya mahasiswa, jadi gelombang masuknya tetap.' : 'Reguler mulai di semester Ganjil, Non-reguler di semester Genap.'}
                  </FieldDescription>
                </Field>
              )}
            />
            <Controller
              name="label"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="label">Kelas</FieldLabel>
                  <Input {...field} id="label" aria-invalid={fieldState.invalid} />
                  <FieldDescription>Kode kelas, mis. FBS-D2 26A. Nama ini yang tampil di semua halaman dan tidak boleh sama dengan kelas lain.</FieldDescription>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            {cohort?.hasClasses ? (
              <Field>
                <FieldLabel>Semester sekarang</FieldLabel>
                <p className="text-sm">Semester ke-{cohort.currentSemester}</p>
                <FieldDescription>Kelas ini sudah punya mata kuliah, jadi semesternya mengikuti mata kuliah itu.</FieldDescription>
              </Field>
            ) : (
            <Controller
              name="currentSemester"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="currentSemester">Semester sekarang</FieldLabel>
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
                  <FieldDescription>Semester kelas ini sekarang. Setelah punya mata kuliah, angka ini mengikuti mata kuliahnya; semester magang tidak dihitung.</FieldDescription>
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
