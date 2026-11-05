import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useCohorts, useJurusan } from '@/features/master/lookups'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { currentYearWita, formatRupiah, formatWita } from '@/lib/format'
import { GENDER_LABELS, LEVELS, LEVEL_LABELS, STATUS_TONES, STUDENT_STATUSES, STUDENT_STATUS_LABELS, TERM_KIND_LABELS } from '@/lib/labels'
import { type StudentFormInput, type StudentFormValues, changedFields, parseAmount, studentFormSchema } from '@/lib/student-form'

export type Student = components['schemas']['StudentSummary']

const NO_COHORT = 'none'

const YEARS = Array.from({ length: currentYearWita() + 1 - 2000 + 1 }, (_, i) => currentYearWita() + 1 - i)

// Creates a student when `student` is absent, otherwise edits it. A side panel keeps the list in view beside the form.
export function StudentFormDialog({ student, onClose }: { student?: Student; onClose: () => void }) {
  const qc = useQueryClient()
  const jurusan = useJurusan()
  const form = useForm<StudentFormInput, unknown, StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: {
      nim: student?.nim ?? '',
      name: student?.name ?? '',
      gender: student?.gender ?? '',
      status: student?.status ?? 'in_house',
      intakeYear: String(student?.intakeYear ?? currentYearWita()),
      intakeTerm: student?.intakeTerm ?? '',
      level: student?.level ?? '',
      jurusanId: student?.jurusan.id ?? '',
      outstandingBalance: String(student?.outstandingBalance ?? 0),
      email: student?.email ?? '',
      phone: student?.phone ?? '',
      cohortId: student?.cohort?.id ?? NO_COHORT,
    },
  })
  const [level, jurusanId, year, amount] = form.watch(['level', 'jurusanId', 'intakeYear', 'outstandingBalance'])
  const ready = Boolean(jurusanId && level && year)
  const cohorts = useCohorts(ready ? { jurusanId, level: level as StudentFormValues['level'] } : undefined)
  const cohortOptions = ready ? (cohorts.data?.items.filter((c) => c.intakeYear === Number(year)) ?? []) : []
  // A kelas only fits one jurusan, program and tahun masuk, so changing those clears it.
  const clearCohort = () => form.setValue('cohortId', NO_COHORT)

  const save = useMutation({
    mutationFn: async (v: StudentFormValues) => {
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
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ['students'] })
      toast.success(student ? `Data ${v.name} disimpan` : `${v.name} ditambahkan`)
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
    disabled?: boolean,
  ) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Select
            disabled={disabled}
            value={field.value}
            onValueChange={(v) => {
              field.onChange(v)
              onChange?.()
            }}
          >
            <SelectTrigger id={name} aria-invalid={fieldState.invalid}>
              <SelectValue placeholder={placeholder ?? 'Pilih'} />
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
    // Non-modal: no blurring backdrop, so the list stays readable and another row can be clicked straight away.
    <Sheet open modal={false} onOpenChange={(open) => !open && onClose()}>
      {/* A new student has no description line; the explicit undefined tells Radix that's intended. */}
      <SheetContent
        className="gap-0 sm:max-w-md"
        {...(student ? {} : { 'aria-describedby': undefined })}
        // Editing opens with focus on the panel itself, not on NIM with its text selected, so a stray keypress can't overwrite it.
        onOpenAutoFocus={(e) => {
          if (!student) return
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
      >
        <SheetHeader className="border-b pr-12">
          <SheetTitle>{student ? student.name : 'Tambah Mahasiswa'}</SheetTitle>
          {student && (
            <SheetDescription className="flex items-center gap-2">
              <span className="font-mono">{student.nim}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONES[student.status]}`}>{STUDENT_STATUS_LABELS[student.status]}</span>
            </SheetDescription>
          )}
        </SheetHeader>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup className="flex-1 overflow-y-auto p-4">
            <FieldSet>
              <FieldLegend>Identitas</FieldLegend>
              <FieldGroup>
                {text('nim', 'NIM', 'font-mono')}
                {text('name', 'Nama lengkap')}
                {select('gender', 'Gender', [
                  { value: 'l', label: GENDER_LABELS.l },
                  { value: 'p', label: GENDER_LABELS.p },
                ])}
              </FieldGroup>
            </FieldSet>
            <FieldSeparator />
            <FieldSet>
              <FieldLegend>Akademik</FieldLegend>
              <FieldGroup>
                {select('status', 'Status pendidikan', STUDENT_STATUSES.map((s) => ({ value: s, label: STUDENT_STATUS_LABELS[s] })))}
                <div className="grid grid-cols-2 gap-4">
                  {select('intakeYear', 'Tahun masuk', (YEARS.includes(student?.intakeYear ?? 0) || !student ? YEARS : [...YEARS, student.intakeYear].sort((a, b) => b - a)).map((y) => ({ value: String(y), label: String(y) })), clearCohort)}
                  {select('intakeTerm', 'Gelombang', [
                    { value: 'ganjil', label: TERM_KIND_LABELS.ganjil },
                    { value: 'genap', label: TERM_KIND_LABELS.genap },
                  ])}
                </div>
                {select('jurusanId', 'Jurusan', (jurusan.data?.items ?? []).map((j) => ({ value: j.id, label: `${j.code} - ${j.name}` })), clearCohort, 'Pilih jurusan')}
                <div className="grid grid-cols-2 gap-4">
                  {select('level', 'Program', LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] })), clearCohort)}
                  {select('cohortId', 'Kelas', [{ value: NO_COHORT, label: 'Tanpa kelas' }, ...cohortOptions.map((c) => ({ value: c.id, label: c.name }))], undefined, undefined, !ready)}
                </div>
              </FieldGroup>
            </FieldSet>
            <FieldSeparator />
            <FieldSet>
              <FieldLegend>Pembayaran</FieldLegend>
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
            </FieldSet>
            <FieldSeparator />
            <FieldSet>
              <FieldLegend>Kontak</FieldLegend>
              <FieldGroup>
                {text('email', 'Email')}
                {text('phone', 'No HP')}
              </FieldGroup>
            </FieldSet>
          </FieldGroup>
          <SheetFooter className="flex-row justify-end border-t">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={save.isPending}>
              Simpan
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  )
}
