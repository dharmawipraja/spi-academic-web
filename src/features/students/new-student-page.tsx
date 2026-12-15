import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useRef } from 'react'
import { FormProvider, type Path, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { BackArrow } from '@/components/back-arrow'
import { UnsavedChangesGuard } from '@/components/unsaved-changes'
import { Button } from '@/components/ui/button'
import { FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import { currentYearWita, todayWita } from '@/lib/format'
import { GENDER_LABELS } from '@/lib/labels'
import { titleCaseName } from '@/lib/payment'
import { NO_COHORT, NO_ORIGIN, type NewStudentInput, type NewStudentValues, newStudentSchema } from '@/lib/student-form'
import { refreshStudentViews } from '@/lib/student-views'
import { KasirNimCheck } from './kasir-nim-check'
import { ProgramFields, TextField } from './student-fields'
import { SelectField } from '@/components/select-field'
import { placeError } from './use-student-patch'

// Today's defaults for a new student
const defaults: NewStudentInput = {
  nim: '',
  nik: '',
  name: '',
  gender: '',
  birthPlace: '',
  birthDate: '',
  intakeYear: String(currentYearWita()),
  intakeWave: 'reguler',
  angkatan: '',
  level: '',
  cameFromLevel: NO_ORIGIN,
  jurusanId: '',
  email: '',
  phone: '',
  address: '',
  cohortId: NO_COHORT,
}

// The on-screen label of each field, in the order the summary lists them
const SUMMARY: [Path<NewStudentInput>, string][] = [
  ['name', 'Nama lengkap'],
  ['nim', 'NIM'],
  ['gender', 'Gender'],
  ['birthPlace', 'Tempat lahir'],
  ['birthDate', 'Tanggal lahir'],
  ['phone', 'No HP'],
  ['nik', 'NIK'],
  ['email', 'Email'],
  ['address', 'Alamat'],
  ['jurusanId', 'Jurusan'],
  ['level', 'Program'],
  ['intakeYear', 'Tahun masuk'],
  ['intakeWave', 'Gelombang masuk'],
  ['angkatan', 'Angkatan'],
  ['cohortId', 'Kelas'],
  ['cameFromLevel', 'Asal'],
]

export function NewStudentPage() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const summaryRef = useRef<HTMLDivElement>(null)
  // shouldFocusError is off: a failed Simpan focuses the summary, and its buttons focus a field
  const form = useForm<NewStudentInput, unknown, NewStudentValues>({ resolver: zodResolver(newStudentSchema), defaultValues: defaults, shouldFocusError: false })
  const save = useMutation({
    mutationFn: async (v: NewStudentValues) =>
      unwrap(
        await api.POST('/api/students', {
          body: {
            nim: v.nim,
            nik: v.nik || null,
            name: v.name,
            gender: v.gender,
            birthPlace: v.birthPlace,
            birthDate: v.birthDate,
            status: 'in_house',
            statusSince: todayWita(),
            intakeYear: Number(v.intakeYear),
            intakeWave: v.intakeWave,
            angkatan: Number(v.angkatan),
            level: v.level,
            cameFromLevel: v.cameFromLevel === NO_ORIGIN ? null : (v.cameFromLevel as 'd1' | 'd2'),
            jurusanId: v.jurusanId,
            email: v.email || null,
            phone: v.phone,
            address: v.address || null,
            cohortId: v.cohortId === NO_COHORT ? null : v.cohortId,
          },
        }),
      ),
    onSuccess: (saved, v) => {
      refreshStudentViews(qc)
      toast.success(`${v.name} ditambahkan`)
      navigate({ to: '/manajemen/mahasiswa/$id', params: { id: saved.id }, search: true, ignoreBlocker: true })
    },
    onError: (e) => {
      const message = placeError(e, form, Object.keys(newStudentSchema.shape))
      if (message) toast.error(message)
    },
  })

  const nim = useWatch({ control: form.control, name: 'nim' })
  // Kasir's name fills Nama only while staff haven't typed one; not marked dirty, so a corrected NIM can replace it
  const fillName = useCallback(
    ({ name }: { name: string }) => {
      if (!form.getFieldState('name').isDirty) form.setValue('name', titleCaseName(name), { shouldValidate: form.formState.submitCount > 0 })
    },
    [form],
  )

  const { errors, submitCount } = form.formState
  const problems = SUMMARY.filter(([field]) => errors[field])
  // After the box has mounted: handleSubmit runs onInvalid before it counts the first submit, so the box isn't there yet
  useEffect(() => {
    if (submitCount > 0 && problems.length > 0) summaryRef.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new Simpan moves focus, not each edit that changes the errors
  }, [submitCount])

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <UnsavedChangesGuard when={form.formState.isDirty && !save.isSuccess} saving={save.isPending} />
      <Link to="/manajemen/mahasiswa" search={true} activeOptions={{ exact: true }} className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline">
        <BackArrow />
        Mahasiswa
      </Link>
      <div>
        <h1 className="text-xl font-semibold">Tambah mahasiswa</h1>
        <p className="text-sm text-muted-foreground">
          Kolom bertanda <span className="text-destructive">*</span> wajib diisi. Mahasiswa baru tercatat In house mulai hari ini.
        </p>
      </div>
      <FormProvider {...form}>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="space-y-4">
          {submitCount > 0 && problems.length > 0 && (
            <div ref={summaryRef} role="alert" tabIndex={-1} className="rounded-md border border-destructive/50 bg-destructive/5 p-3 text-sm">
              <p className="font-medium text-destructive">Periksa isian berikut:</p>
              <ul className="mt-1 space-y-0.5">
                {problems.map(([field, label]) => (
                  <li key={field}>
                    <button type="button" onClick={() => form.setFocus(field)} className="text-left underline-offset-4 hover:underline">
                      {label}: {errors[field]?.message as string}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid gap-6 sm:grid-cols-2">
            <FieldSet>
              <FieldLegend>Data diri</FieldLegend>
              <FieldGroup>
                <TextField name="name" label="Nama lengkap" required />
                <TextField name="nim" label="NIM" required mono after={<KasirNimCheck nim={nim} onFound={fillName} />} />
                <SelectField control={form.control} name="gender" label="Gender" options={[{ value: 'l', label: GENDER_LABELS.l }, { value: 'p', label: GENDER_LABELS.p }]} required />
                <TextField name="birthPlace" label="Tempat lahir" required />
                <TextField name="birthDate" label="Tanggal lahir" required type="date" min="1950-01-01" max={todayWita()} />
                <TextField name="phone" label="No HP" required />
                <TextField name="nik" label="NIK" mono numeric hint="16 angka sesuai KTP" />
                <TextField name="email" label="Email" />
                <TextField name="address" label="Alamat" multiline hint="Boleh kosong" />
              </FieldGroup>
            </FieldSet>
            <FieldSet>
              <FieldLegend>Program</FieldLegend>
              <FieldGroup>
                <ProgramFields />
              </FieldGroup>
            </FieldSet>
          </div>
          <div className="flex justify-end gap-2">
            <Button asChild variant="outline">
              <Link to="/manajemen/mahasiswa" search={true} activeOptions={{ exact: true }}>
                Batal
              </Link>
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Menyimpan…' : 'Simpan'}
            </Button>
          </div>
        </form>
      </FormProvider>
    </div>
  )
}
