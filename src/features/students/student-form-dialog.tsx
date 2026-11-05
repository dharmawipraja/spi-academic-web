import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useCohorts, useJurusan } from '@/features/master/lookups'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { currentYearWita, formatRupiah, formatWita } from '@/lib/format'
import { GENDER_LABELS, LEVELS, LEVEL_LABELS, STUDENT_STATUSES, STUDENT_STATUS_LABELS, TERM_KIND_LABELS } from '@/lib/labels'
import { changedFields, parseAmount } from '@/lib/student-form'

export type Student = components['schemas']['StudentSummary']

const NO_COHORT = 'none'
const schema = z.object({
  nim: z.string().trim().regex(/^[A-Z0-9][A-Z0-9./-]{2,19}$/, 'NIM 3-20 karakter: huruf besar, angka, titik, garis miring atau tanda hubung'),
  name: z.string().trim().min(1, 'Nama lengkap wajib diisi'),
  gender: z.enum(['l', 'p']),
  status: z.enum(STUDENT_STATUSES),
  intakeYear: z.string().min(1, 'Tahun masuk wajib dipilih'),
  intakeTerm: z.enum(['ganjil', 'genap']),
  level: z.enum(LEVELS),
  jurusanId: z.string().min(1, 'Jurusan wajib dipilih'),
  outstandingBalance: z.string().refine((s) => !Number.isNaN(parseAmount(s)), 'Isi angka saja, titik boleh dipakai sebagai pemisah ribuan'),
  email: z.union([z.literal(''), z.email('Email tidak valid')]),
  phone: z.string().trim(),
  cohortId: z.string(),
})
type Values = z.infer<typeof schema>

const YEARS = Array.from({ length: currentYearWita() + 1 - 2015 + 1 }, (_, i) => currentYearWita() + 1 - i)

// Creates a student when `student` is absent, otherwise edits it.
export function StudentFormDialog({ student, onClose }: { student?: Student; onClose: () => void }) {
  const qc = useQueryClient()
  const jurusan = useJurusan()
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      nim: student?.nim ?? '',
      name: student?.name ?? '',
      gender: student?.gender ?? 'l',
      status: student?.status ?? 'in_house',
      intakeYear: String(student?.intakeYear ?? currentYearWita()),
      intakeTerm: student?.intakeTerm ?? 'ganjil',
      level: student?.level ?? 'd3',
      jurusanId: student?.jurusan.id ?? '',
      outstandingBalance: String(student?.outstandingBalance ?? 0),
      email: student?.email ?? '',
      phone: student?.phone ?? '',
      cohortId: student?.cohort?.id ?? NO_COHORT,
    },
  })
  const [level, jurusanId, year, amount] = form.watch(['level', 'jurusanId', 'intakeYear', 'outstandingBalance'])
  const cohorts = useCohorts(jurusanId ? { jurusanId, level } : undefined)
  const cohortOptions = jurusanId ? (cohorts.data?.items.filter((c) => c.intakeYear === Number(year)) ?? []) : []
  // A kelas only fits one jurusan, program and tahun masuk, so changing those clears it.
  const clearCohort = () => form.setValue('cohortId', NO_COHORT)

  const save = useMutation({
    mutationFn: async (v: Values) => {
      const body = {
        nim: v.nim,
        name: v.name,
        gender: v.gender,
        status: v.status,
        intakeYear: Number(v.intakeYear),
        intakeTerm: v.intakeTerm,
        level: v.level,
        jurusanId: v.jurusanId,
        outstandingBalance: parseAmount(v.outstandingBalance),
        email: v.email || null,
        phone: v.phone || null,
        cohortId: v.cohortId === NO_COHORT ? null : v.cohortId,
      }
      if (!student) return unwrap(await api.POST('/api/students', { body }))
      const original = { ...body, nim: student.nim, name: student.name, gender: student.gender, status: student.status, intakeYear: student.intakeYear, intakeTerm: student.intakeTerm, level: student.level, jurusanId: student.jurusan.id, outstandingBalance: student.outstandingBalance, email: student.email, phone: student.phone, cohortId: student.cohort?.id ?? null }
      return unwrap(await api.PATCH('/api/students/{id}', { params: { path: { id: student.id } }, body: changedFields(original, body) }))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['students'] })
      onClose()
    },
    onError: (e) => {
      const field = e instanceof ApiError ? ({ NIM_TAKEN: 'nim', EMAIL_TAKEN: 'email', COHORT_MISMATCH: 'cohortId' } as const)[e.code] : undefined
      if (field) form.setError(field, { message: e.message })
      else toast.error(e.message)
    },
  })

  const text = (name: 'nim' | 'name' | 'email' | 'phone', label: string, className?: string) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input {...field} id={name} className={className} aria-invalid={fieldState.invalid} />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )

  const select = (
    name: 'gender' | 'status' | 'intakeYear' | 'intakeTerm' | 'level' | 'jurusanId' | 'cohortId',
    label: string,
    options: { value: string; label: string }[],
    onChange?: () => void,
    placeholder?: string,
  ) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Select
            value={field.value}
            onValueChange={(v) => {
              field.onChange(v)
              onChange?.()
            }}
          >
            <SelectTrigger id={name} aria-invalid={fieldState.invalid}>
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )

  const parsed = parseAmount(amount)
  const hint = Number.isNaN(parsed) ? undefined : parsed === 0 ? 'Tampil sebagai Lunas' : `Tampil sebagai ${formatRupiah(parsed)}`

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{student ? 'Ubah Mahasiswa' : 'Tambah Mahasiswa'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {text('nim', 'NIM', 'font-mono')}
            {text('name', 'Nama lengkap')}
            {select('gender', 'Gender', [
              { value: 'l', label: GENDER_LABELS.l },
              { value: 'p', label: GENDER_LABELS.p },
            ])}
            {select('status', 'Status pendidikan', STUDENT_STATUSES.map((s) => ({ value: s, label: STUDENT_STATUS_LABELS[s] })))}
            {select('intakeYear', 'Tahun masuk', YEARS.map((y) => ({ value: String(y), label: String(y) })), clearCohort)}
            {select('intakeTerm', 'Gelombang', [
              { value: 'ganjil', label: TERM_KIND_LABELS.ganjil },
              { value: 'genap', label: TERM_KIND_LABELS.genap },
            ])}
            {select('level', 'Program', LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] })), clearCohort)}
            {select('jurusanId', 'Jurusan', (jurusan.data?.items ?? []).map((j) => ({ value: j.id, label: `${j.code} - ${j.name}` })), clearCohort, 'Pilih jurusan')}
            <Controller
              name="outstandingBalance"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="outstandingBalance">Sisa tagihan (Rp)</FieldLabel>
                  <Input {...field} id="outstandingBalance" inputMode="numeric" aria-invalid={fieldState.invalid} />
                  {hint && <FieldDescription>{hint}</FieldDescription>}
                  {student?.balanceUpdatedAt && (
                    <FieldDescription>
                      Sisa tagihan terakhir diubah {formatWita(student.balanceUpdatedAt)}
                      {student.balanceUpdatedBy && ` oleh ${student.balanceUpdatedBy.name}`}
                    </FieldDescription>
                  )}
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            {text('email', 'Email')}
            {text('phone', 'No HP')}
            {select('cohortId', 'Kelas', [{ value: NO_COHORT, label: 'Tanpa kelas' }, ...cohortOptions.map((c) => ({ value: c.id, label: c.name }))])}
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
