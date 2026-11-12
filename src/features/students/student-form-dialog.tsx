import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { type Control, Controller, type FieldValues, type Path, useForm, useWatch } from 'react-hook-form'
import { PencilIcon } from 'lucide-react'
import { toast } from 'sonner'
import { type DetailSection, DetailSections, Empty } from '@/components/detail-sections'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useCohorts, useJurusan, useLecturers, usePartnerOptions } from '@/features/master/lookups'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { currentYearWita, formatRupiah, formatWita } from '@/lib/format'
import { GENDER_LABELS, LEVELS, LEVEL_LABELS, MANUAL_STATUSES, STATUS_TONES, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { SisaBayar } from './sisa-bayar'
import { AlumniDialog } from './alumni-dialog'
import { CancelLulusDialog } from './cancel-lulus-dialog'
import { StudentRecord, type StudentRecordActions } from './student-record'
import { UploadLaporanDialog } from '@/features/graduation/upload-laporan-dialog'
import { type PaymentFormValues, type StudentFormInput, type StudentFormValues, changedFields, parseAmount, paymentFormSchema, remaining, studentFormSchema, toPayment } from '@/lib/student-form'

export type Student = components['schemas']['StudentSummary']

const NO_COHORT = 'none'
const NO_SUPERVISOR = 'none'
const NO_PARTNER = 'none'

const YEARS = Array.from({ length: currentYearWita() + 1 - 2000 + 1 }, (_, i) => currentYearWita() + 1 - i)

const valuesOf = (student?: Student): StudentFormInput => ({
  nim: student?.nim ?? '',
  nik: student?.nik ?? '',
  name: student?.name ?? '',
  gender: student?.gender ?? '',
  // A Lulus student has no select; in_house is only a placeholder and never sent
  status: student && student.status !== 'lulus' ? student.status : 'in_house',
  intakeYear: String(student?.intakeYear ?? currentYearWita()),
  angkatan: student?.angkatan == null ? '' : String(student.angkatan),
  level: student?.level ?? '',
  jurusanId: student?.jurusan.id ?? '',
  // Blank means belum diisi, which is where a new student starts
  totalFee: student?.totalFee == null ? '' : String(student.totalFee),
  paidAmount: student?.paidAmount == null ? '' : String(student.paidAmount),
  email: student?.email ?? '',
  phone: student?.phone ?? '',
  cohortId: student?.cohort?.id ?? NO_COHORT,
  ojtPartnerId: student?.ojtPartner?.id ?? NO_PARTNER,
  supervisorId: student?.supervisor?.id ?? NO_SUPERVISOR,
})

// Without `student` it opens as the Tambah form. With one, it shows the record read-only first and Ubah turns
// the same panel into the form. A side panel keeps the list in view beside it.
// paymentOnly is for Staf Keuangan: Ubah opens just Total bayar and Sisa bayar.
export function StudentFormDialog({ student, paymentOnly = false, onClose }: { student?: Student; paymentOnly?: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const jurusan = useJurusan()
  // Only the full form picks a pembimbing
  const lecturers = useLecturers(!paymentOnly)
  const partners = usePartnerOptions(!paymentOnly)
  // The record as last saved here, so the detail view and the next edit's diff don't wait for the list to refetch
  const [current, setCurrent] = useState(student)
  const [editing, setEditing] = useState(!student)
  const [action, setAction] = useState<'upload' | 'cancel' | 'alumni' | null>(null)
  const form = useForm<StudentFormInput, unknown, StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: valuesOf(student),
  })
  // Ubah unmounts the button that had focus, so move it to the first field
  useEffect(() => {
    if (editing && current && !paymentOnly) form.setFocus('nim')
  }, [editing, current, paymentOnly, form])
  const [level, jurusanId, year, total, paid] = form.watch(['level', 'jurusanId', 'intakeYear', 'totalFee', 'paidAmount'])
  const ready = Boolean(jurusanId && level && year)
  const cohorts = useCohorts(ready ? { jurusanId, level: level as StudentFormValues['level'] } : undefined)
  const cohortOptions = ready ? (cohorts.data?.items.filter((c) => c.intakeYear === Number(year)) ?? []) : []
  // A kelas only fits one jurusan, program and tahun masuk, so changing those clears it.
  const clearCohort = () => form.setValue('cohortId', NO_COHORT)
  // A pembimbing who has since left still shows, so opening the form doesn't silently drop them
  const lecturerOptions = [...(lecturers.data?.items ?? [])]
  if (current?.supervisor && !lecturerOptions.some((l) => l.id === current.supervisor!.id)) lecturerOptions.push({ ...current.supervisor, email: null })
  // The same for a tempat OJT beyond the listed partners
  const partnerOptions: { id: string; name: string }[] = [...(partners.data?.items ?? [])]
  if (current?.ojtPartner && !partnerOptions.some((p) => p.id === current.ojtPartner!.id)) partnerOptions.push(current.ojtPartner)

  const save = useMutation({
    mutationFn: async (v: StudentFormValues) => {
      const body = {
        nim: v.nim,
        nik: v.nik || null,
        name: v.name,
        gender: v.gender,
        status: v.status,
        intakeYear: Number(v.intakeYear),
        angkatan: v.angkatan ? Number(v.angkatan) : null,
        level: v.level,
        jurusanId: v.jurusanId,
        ...toPayment(v.totalFee, v.paidAmount),
        email: v.email || null,
        phone: v.phone || null,
        cohortId: v.cohortId === NO_COHORT ? null : v.cohortId,
        ojtPartnerId: v.ojtPartnerId === NO_PARTNER ? null : v.ojtPartnerId,
        supervisorId: v.supervisorId === NO_SUPERVISOR ? null : v.supervisorId,
      }
      if (!current) return unwrap(await api.POST('/api/students', { body }))
      const c = current
      const original = { nim: c.nim, nik: c.nik, name: c.name, gender: c.gender, status: c.status === 'lulus' ? 'in_house' : c.status, intakeYear: c.intakeYear, angkatan: c.angkatan, level: c.level, jurusanId: c.jurusan.id, totalFee: c.totalFee, paidAmount: c.paidAmount, email: c.email, phone: c.phone, cohortId: c.cohort?.id ?? null, ojtPartnerId: c.ojtPartner?.id ?? null, supervisorId: c.supervisor?.id ?? null }
      return unwrap(await api.PATCH('/api/students/{id}', { params: { path: { id: c.id } }, body: changedFields(original, body) }))
    },
    onSuccess: (saved, v) => {
      qc.invalidateQueries({ queryKey: ['students'] })
      if (!current) {
        toast.success(`${v.name} ditambahkan`)
        onClose()
        return
      }
      toast.success(`Data ${v.name} disimpan`)
      setCurrent(saved)
      form.reset(valuesOf(saved))
      setEditing(false)
    },
    onError: (e) => {
      const field = e instanceof ApiError ? ({ NIM_TAKEN: 'nim', EMAIL_TAKEN: 'email', COHORT_MISMATCH: 'cohortId', PARTNER_NOT_FOUND: 'ojtPartnerId', NOT_A_LECTURER: 'supervisorId', PAID_OVER_TOTAL: 'paidAmount', TOTAL_FEE_MISSING: 'paidAmount' } as const)[e.code] : undefined
      if (field) form.setError(field, { message: e.message })
      else toast.error(e.message)
    },
  })

  const text = (name: 'nim' | 'nik' | 'angkatan' | 'name' | 'email' | 'phone', label: string, className?: string, inputMode?: 'numeric') => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input {...field} id={name} className={className} inputMode={inputMode} aria-invalid={fieldState.invalid} />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )

  const select = (
    name: 'gender' | 'status' | 'intakeYear' | 'level' | 'jurusanId' | 'cohortId' | 'ojtPartnerId' | 'supervisorId',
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

  // After upload, Batalkan lulus or Status alumni the action has succeeded: close its dialog, refresh the table, then show the fresh student.
  // A failed reload leaves the panel as it was.
  const reload = async () => {
    setAction(null)
    qc.invalidateQueries({ queryKey: ['students'] })
    if (!current) return
    try {
      const fresh = unwrap(await api.GET('/api/students/{id}', { params: { path: { id: current.id } } }))
      setCurrent(fresh)
      form.reset(valuesOf(fresh))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal memuat data mahasiswa')
    }
  }

  // Batal on a record drops the changes and goes back to its detail; on Tambah it closes the panel
  const cancel = () => {
    if (!current) return onClose()
    form.reset(valuesOf(current))
    setEditing(false)
  }

  return (
    // Non-modal: no blurring backdrop, so the list stays readable and another row can be clicked straight away.
    <Sheet open modal={false} onOpenChange={(open) => !open && onClose()}>
      {/* A new student has no description line; the explicit undefined tells Radix that's intended. */}
      <SheetContent
        className="gap-0 sm:max-w-md"
        {...(current ? {} : { 'aria-describedby': undefined })}
        // The action dialogs open over the non-modal panel; without this, their focus and clicks would close it
        onInteractOutside={(e) => action && e.preventDefault()}
        // A record opens with focus on the panel itself; only Tambah starts in the first field.
        onOpenAutoFocus={(e) => {
          if (!student) return
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
      >
        <SheetHeader className="border-b pr-12">
          <SheetTitle>{current ? current.name : 'Tambah Mahasiswa'}</SheetTitle>
          {current && (
            <SheetDescription className="flex items-center gap-2">
              <span className="font-mono">{current.nim}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONES[current.status]}`}>{STUDENT_STATUS_LABELS[current.status]}</span>
              {editing && <span className="text-xs">· Sedang diubah</span>}
            </SheetDescription>
          )}
        </SheetHeader>
        {current && !editing ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <StudentDetail student={current} linkWisuda={!paymentOnly} actions={paymentOnly ? undefined : { onEdit: () => setEditing(true), onUpload: () => setAction('upload'), onCancelLulus: () => setAction('cancel'), onAlumni: () => setAction('alumni') }} />
            <SheetFooter className="flex-row justify-end border-t">
              <Button type="button" variant="outline" onClick={onClose}>
                Tutup
              </Button>
              <Button type="button" onClick={() => setEditing(true)}>
                <PencilIcon />
                {paymentOnly ? 'Ubah pembayaran' : 'Ubah'}
              </Button>
            </SheetFooter>
          </div>
        ) : current && paymentOnly ? (
          <PaymentForm
            student={current}
            onSaved={(saved) => {
              setCurrent(saved)
              form.reset(valuesOf(saved))
              setEditing(false)
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup className="flex-1 overflow-y-auto p-4">
            <FieldSet>
              <FieldLegend>Identitas</FieldLegend>
              <FieldGroup>
                {text('nim', 'NIM', 'font-mono')}
                {text('nik', 'NIK', 'font-mono', 'numeric')}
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
                {current?.status !== 'lulus' && select('status', 'Status perkuliahan', MANUAL_STATUSES.map((s) => ({ value: s, label: STUDENT_STATUS_LABELS[s] })))}
                <div className="grid grid-cols-2 gap-4">
                  {select('intakeYear', 'Tahun masuk', (YEARS.includes(current?.intakeYear ?? 0) || !current ? YEARS : [...YEARS, current.intakeYear].sort((a, b) => b - a)).map((y) => ({ value: String(y), label: String(y) })), clearCohort)}
                  {text('angkatan', 'Angkatan', undefined, 'numeric')}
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
              <FieldLegend>OJT dan pembimbing</FieldLegend>
              <FieldGroup>
                {select('ojtPartnerId', 'Tempat OJT', [{ value: NO_PARTNER, label: 'Tanpa tempat OJT' }, ...partnerOptions.map((p) => ({ value: p.id, label: p.name }))])}
                {select('supervisorId', 'Dosen pembimbing', [{ value: NO_SUPERVISOR, label: 'Tanpa pembimbing' }, ...lecturerOptions.map((l) => ({ value: l.id, label: l.name }))])}
              </FieldGroup>
            </FieldSet>
            <FieldSeparator />
            <FieldSet>
              <FieldLegend>Pembayaran</FieldLegend>
              <FieldGroup>
                <AmountField control={form.control} name="totalFee" label="Total bayar (Rp)" hint={totalHint(total)} />
                <AmountField control={form.control} name="paidAmount" label="Sudah dibayar (Rp)" hint={paidHint(total, paid)} stamp={current} />
              </FieldGroup>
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
            <Button type="button" variant="outline" onClick={cancel}>
              Batal
            </Button>
            <Button type="submit" disabled={save.isPending}>
              Simpan
            </Button>
          </SheetFooter>
        </form>
        )}
      </SheetContent>
      {current && action === 'upload' && <UploadLaporanDialog student={current} onClose={() => setAction(null)} onUploaded={() => void reload()} />}
      {current && action === 'cancel' && <CancelLulusDialog student={current} onDone={() => void reload()} onClose={() => setAction(null)} />}
      {current && action === 'alumni' && <AlumniDialog target={{ ids: [current.id] }} student={current} onDone={() => void reload()} onClose={() => setAction(null)} />}
    </Sheet>
  )
}

// The record read-only, in the form's sections and labels, so Ubah keeps every field where it was.
// linkWisuda: only Staf Akademik can open the Wisuda page the line points to
function StudentDetail({ student: s, linkWisuda, actions }: { student: Student; linkWisuda: boolean; actions?: StudentRecordActions }) {
  const sections: DetailSection[] = [
    {
      title: 'Identitas',
      rows: [
        { label: 'NIM', value: <span className="font-mono">{s.nim}</span> },
        { label: 'NIK', value: s.nik ? <span className="font-mono">{s.nik}</span> : <Empty /> },
        { label: 'Nama lengkap', value: s.name },
        { label: 'Gender', value: GENDER_LABELS[s.gender] },
      ],
    },
    {
      title: 'Akademik',
      rows: [
        { label: 'Tahun masuk', value: s.intakeYear },
        { label: 'Angkatan', value: s.angkatan ?? <Empty /> },
        { label: 'Jurusan', value: `${s.jurusan.code} - ${s.jurusan.name}` },
        { label: 'Program', value: LEVEL_LABELS[s.level] },
        { label: 'Kelas', value: s.cohort?.name ?? <Empty /> },
      ],
    },
    {
      title: 'OJT dan pembimbing',
      rows: [
        { label: 'Tempat OJT', value: s.ojtPartner?.name ?? <Empty /> },
        { label: 'Dosen pembimbing', value: s.supervisor?.name ?? <Empty /> },
      ],
    },
    {
      title: 'Pembayaran',
      rows: [
        { label: 'Total bayar', value: s.totalFee === null ? <span className="text-muted-foreground">Belum diisi</span> : <span className="tabular-nums">{formatRupiah(s.totalFee)}</span> },
        { label: 'Sudah dibayar', value: s.paidAmount === null ? <Empty /> : <span className="tabular-nums">{formatRupiah(s.paidAmount)}</span> },
        {
          label: 'Sisa bayar',
          value: (
            <>
              {s.totalFee === null ? <Empty /> : <SisaBayar student={s} />}
              {s.balanceUpdatedAt && (
                <div className="text-xs text-muted-foreground">
                  Diubah {formatWita(s.balanceUpdatedAt)}
                  {s.balanceUpdatedBy && ` oleh ${s.balanceUpdatedBy.name}`}
                </div>
              )}
            </>
          ),
        },
      ],
    },
    {
      title: 'Kontak',
      rows: [
        { label: 'Email', value: s.email ?? <Empty /> },
        { label: 'No HP', value: s.phone ?? <Empty /> },
      ],
    },
  ]
  return (
    // A block parent: DetailSections' own flex-1 scroll box then just grows, and this one scrolls record and sections together
    <div className="flex-1 overflow-y-auto">
      <StudentRecord student={s} linkWisuda={linkWisuda} actions={actions} />
      <DetailSections sections={sections} />
    </div>
  )
}

// How each amount will read, so a missing or extra zero shows before saving
const totalHint = (v: string) => {
  if (v.trim() === '') return 'Kosong berarti belum diisi'
  const n = parseAmount(v)
  return Number.isNaN(n) ? undefined : formatRupiah(n)
}
// The paid amount, then what's left: the Sisa bayar the table will show
const paidHint = (total: string, paid: string) => {
  if (total.trim() === '') return undefined
  const p = parseAmount(paid)
  const left = remaining(total, paid)
  if (Number.isNaN(p)) return undefined
  if (Number.isNaN(left) || left < 0) return formatRupiah(p)
  return `${formatRupiah(p)} · ${left === 0 ? 'Lunas' : `Sisa ${formatRupiah(left)}`}`
}

// A rupiah input for either form; with `stamp`, it also says when the amounts last changed and by whom
function AmountField<T extends FieldValues>({ control, name, label, hint, stamp }: { control: Control<T>; name: Path<T>; label: string; hint?: string; stamp?: Student }) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input {...field} value={field.value as string} id={name} inputMode="numeric" aria-invalid={fieldState.invalid} />
          {hint && <FieldDescription>{hint}</FieldDescription>}
          {stamp?.balanceUpdatedAt && (
            <FieldDescription>
              Pembayaran terakhir diubah {formatWita(stamp.balanceUpdatedAt)}
              {stamp.balanceUpdatedBy && ` oleh ${stamp.balanceUpdatedBy.name}`}
            </FieldDescription>
          )}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}

// Staf Keuangan's Ubah: only the two amounts, saved through the payment route
function PaymentForm({ student, onSaved, onCancel }: { student: Student; onSaved: (saved: Student) => void; onCancel: () => void }) {
  const qc = useQueryClient()
  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: { totalFee: student.totalFee == null ? '' : String(student.totalFee), paidAmount: student.paidAmount == null ? '' : String(student.paidAmount) },
  })
  useEffect(() => form.setFocus('totalFee'), [form])
  const [total, paid] = useWatch({ control: form.control, name: ['totalFee', 'paidAmount'] })
  const save = useMutation({
    mutationFn: async (v: PaymentFormValues) => {
      const original = { totalFee: student.totalFee, paidAmount: student.paidAmount }
      const body = changedFields(original, toPayment(v.totalFee, v.paidAmount))
      return unwrap(await api.PATCH('/api/students/{id}/payment', { params: { path: { id: student.id } }, body }))
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['students'] })
      toast.success(`Pembayaran ${saved.name} disimpan`)
      onSaved(saved)
    },
    onError: (e) => {
      if (e instanceof ApiError && (e.code === 'PAID_OVER_TOTAL' || e.code === 'TOTAL_FEE_MISSING')) form.setError('paidAmount', { message: e.message })
      else toast.error(e.message)
    },
  })
  return (
    <form className="flex min-h-0 flex-1 flex-col" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
      <FieldGroup className="flex-1 overflow-y-auto p-4">
        <FieldSet>
          <FieldLegend>Pembayaran</FieldLegend>
          <FieldGroup>
            <AmountField control={form.control} name="totalFee" label="Total bayar (Rp)" hint={totalHint(total)} />
            <AmountField control={form.control} name="paidAmount" label="Sudah dibayar (Rp)" hint={paidHint(total, paid)} stamp={student} />
          </FieldGroup>
        </FieldSet>
      </FieldGroup>
      <SheetFooter className="flex-row justify-end border-t">
        <Button type="button" variant="outline" onClick={onCancel}>
          Batal
        </Button>
        <Button type="submit" disabled={save.isPending}>
          Simpan
        </Button>
      </SheetFooter>
    </form>
  )
}
