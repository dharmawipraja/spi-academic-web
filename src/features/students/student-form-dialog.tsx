import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { type Control, Controller, type FieldValues, type Path, useForm } from 'react-hook-form'
import { PencilIcon } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { type DetailSection, DetailSections, Empty } from '@/components/detail-sections'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useCohorts, useJurusan, useLecturers, usePartnerOptions } from '@/features/master/lookups'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { currentYearWita, formatRupiah, formatWita, todayWita } from '@/lib/format'
import { GENDER_LABELS, LEVELS, LEVEL_LABELS, MANUAL_STATUSES, STATUS_TONES, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { originLabel } from '@/lib/origin'
import { SisaBayar } from './sisa-bayar'
import { ProgramHistory } from './program-history'
import { AlumniDialog } from './alumni-dialog'
import { CancelLulusDialog } from './cancel-lulus-dialog'
import { CancelContinueDialog } from './cancel-continue-dialog'
import { ContinueProgramDialog } from './continue-program-dialog'
import { SelectField } from './select-field'
import { StudentRecord, type StudentRecordActions } from './student-record'
import { UploadLaporanDialog } from '@/features/graduation/upload-laporan-dialog'
import { INTAKE_YEARS as YEARS, type KeptStatus, NO_COHORT, NO_ORIGIN, levelsBelow, type StudentFormInput, type StudentFormValues, kelasMove, parseAmount, remaining, studentFormSchemaFor, studentPatch, toPayment } from '@/lib/student-form'

export type Student = components['schemas']['StudentSummary']

// The form field a 422 from the API names, when it is one of ours
const FIELDS = ['nim', 'nik', 'name', 'angkatan', 'email', 'phone', 'statusReason', 'statusSince'] as const
const serverField = (details: unknown): (typeof FIELDS)[number] | undefined => {
  const path = Array.isArray(details) ? (details[0] as { path?: unknown[] } | undefined)?.path?.[0] : undefined
  return FIELDS.find((f) => f === path)
}

const NO_SUPERVISOR = 'none'
const NO_PARTNER = 'none'

const valuesOf = (student?: Student): StudentFormInput => ({
  nim: student?.nim ?? '',
  nik: student?.nik ?? '',
  name: student?.name ?? '',
  gender: student?.gender ?? '',
  // A Lulus student has no select; in_house is only a placeholder and never sent
  status: student && student.status !== 'lulus' && student.status !== 'naik_program' ? student.status : 'in_house',
  // A new student's status begins today; an imported one may have no day
  statusSince: student ? (student.statusSince ?? '') : todayWita(),
  statusReason: student?.statusReason ?? '',
  intakeYear: String(student?.intakeYear ?? currentYearWita()),
  angkatan: student?.angkatan == null ? '' : String(student.angkatan),
  level: student?.level ?? '',
  cameFromLevel: student?.origin.fromLevel ?? NO_ORIGIN,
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
// onSaved: the record changed, so it may no longer match the list's filter; the page unticks it
export function StudentFormDialog({ student, onSaved, onClose }: { student?: Student; onSaved?: () => void; onClose: () => void }) {
  const qc = useQueryClient()
  const jurusan = useJurusan()
  const lecturers = useLecturers()
  const partners = usePartnerOptions()
  // The record as last saved here, so the detail view and the next edit's diff don't wait for the list to refetch
  const [current, setCurrent] = useState(student)
  const [editing, setEditing] = useState(!student)
  const [action, setAction] = useState<'upload' | 'cancel' | 'continue' | 'cancelContinue' | 'restore' | 'alumni' | null>(null)
  // The status and Sejak last saved: a Sejak an older release allowed (after today, before 2000) is only checked once the
  // status or the date changes, since the save doesn't send it otherwise
  const kept = useRef<KeptStatus | undefined>(undefined)
  useEffect(() => {
    kept.current = current ? { status: valuesOf(current).status, statusSince: valuesOf(current).statusSince } : undefined
  }, [current])
  const form = useForm<StudentFormInput, unknown, StudentFormValues>({
    resolver: (values, context, options) => zodResolver(studentFormSchemaFor(kept.current))(values, context, options),
    defaultValues: valuesOf(student),
  })
  // Ubah unmounts the button that had focus, so move it to the field the button was about: the first one for Ubah data,
  // Status perkuliahan for Ubah status perkuliahan (focus also scrolls it into view)
  const [focusField, setFocusField] = useState<'nim' | 'status'>('nim')
  useEffect(() => {
    if (editing && current) form.setFocus(focusField)
  }, [editing, current, form, focusField])
  const edit = (field: 'nim' | 'status') => () => {
    setFocusField(field)
    setEditing(true)
  }
  const [level, jurusanId, year, total, paid, status, cohortId] = form.watch(['level', 'jurusanId', 'intakeYear', 'totalFee', 'paidAmount', 'status', 'cohortId'])
  // What a graduate finished is locked; the next program is a new row, made with Lanjut program
  const graduated = current?.status === 'lulus' || current?.status === 'naik_program'
  // Cuti and Keluar are saved with their reason
  const away = status === 'cuti' || status === 'keluar'
  // A new status begins today with its own reason (a Cuti reason is not a Keluar reason); picking the old one again
  // puts its day and reason back
  const statusChanged = () => {
    const back = !!current && form.getValues('status') === current.status
    form.setValue('statusSince', back ? (current.statusSince ?? '') : todayWita())
    form.setValue('statusReason', back ? (current.statusReason ?? '') : '')
  }
  // Training and Lulus keep their tempat OJT and pembimbing, so "Tanpa ..." would always be refused. Its option is
  // hidden then, so a field still on it is emptied to show "Pilih" (an empty one is sent as none, like "Tanpa")
  const placementKept = graduated || status === 'training'
  useEffect(() => {
    if (!placementKept) return
    if (form.getValues('ojtPartnerId') === NO_PARTNER) form.setValue('ojtPartnerId', '')
    if (form.getValues('supervisorId') === NO_SUPERVISOR) form.setValue('supervisorId', '')
  }, [placementKept, form])
  const ready = Boolean(jurusanId && level && year)
  const cohorts = useCohorts(ready ? { jurusanId, level: level as StudentFormValues['level'] } : undefined)
  const cohortOptions = ready ? (cohorts.data?.items.filter((c) => c.intakeYear === Number(year)) ?? []) : []
  // A kelas only fits one jurusan, program and tahun masuk, so changing those clears it.
  const clearCohort = () => form.setValue('cohortId', NO_COHORT)
  // Asal is set on Tambah, or on an entry that did not continue from another one; the program it continued from is shown in Riwayat program
  const showOrigin = !current || !current.origin.fromProfileId
  // A new Program may no longer be above the chosen Asal: back to Baru
  const programChosen = () => {
    clearCohort()
    const from = form.getValues('cameFromLevel')
    if (from !== NO_ORIGIN && !levelsBelow(form.getValues('level') as StudentFormValues['level']).includes(from as StudentFormValues['level'])) form.setValue('cameFromLevel', NO_ORIGIN)
  }
  // What happens to the student's kelas kuliah when the kelas changes, said under Kelas before saving and in the toast after
  const move = current
    ? kelasMove({
        from: current.cohort?.id ?? null,
        to: cohortId === NO_COHORT ? null : cohortId,
        toName: cohortOptions.find((c) => c.id === cohortId)?.name ?? 'baru',
        status: graduated ? 'lulus' : status,
        cleared: cohortId === NO_COHORT && (year !== String(current.intakeYear) || jurusanId !== current.jurusan.id || level !== current.level),
      })
    : null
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
        // Left out when blank: the API then dates a status change today, and keeps the reason rule
        statusSince: v.statusSince || undefined,
        statusReason: (v.status === 'cuti' || v.status === 'keluar') && v.statusReason ? v.statusReason : undefined,
        intakeYear: Number(v.intakeYear),
        angkatan: Number(v.angkatan),
        level: v.level,
        cameFromLevel: v.cameFromLevel === NO_ORIGIN ? null : (v.cameFromLevel as 'd1' | 'd2'),
        jurusanId: v.jurusanId,
        ...toPayment(v.totalFee, v.paidAmount),
        email: v.email || null,
        phone: v.phone,
        cohortId: v.cohortId === NO_COHORT ? null : v.cohortId,
        ojtPartnerId: v.ojtPartnerId === NO_PARTNER || !v.ojtPartnerId ? null : v.ojtPartnerId,
        supervisorId: v.supervisorId === NO_SUPERVISOR || !v.supervisorId ? null : v.supervisorId,
      }
      if (!current) return unwrap(await api.POST('/api/students', { body }))
      const c = current
      const original = { nim: c.nim, nik: c.nik, name: c.name, gender: c.gender, status: c.status === 'lulus' || c.status === 'naik_program' ? 'in_house' : c.status, statusSince: c.statusSince ?? undefined, statusReason: c.statusReason ?? undefined, intakeYear: c.intakeYear, angkatan: c.angkatan ?? undefined, level: c.level, cameFromLevel: c.origin.fromLevel, jurusanId: c.jurusan.id, totalFee: c.totalFee, paidAmount: c.paidAmount, email: c.email, phone: c.phone ?? undefined, cohortId: c.cohort?.id ?? null, ojtPartnerId: c.ojtPartner?.id ?? null, supervisorId: c.supervisor?.id ?? null }
      return unwrap(await api.PATCH('/api/students/{id}', { params: { path: { id: c.id } }, body: studentPatch(original, body) }))
    },
    onSuccess: (saved, v) => {
      qc.invalidateQueries({ queryKey: ['students'] })
      onSaved?.()
      // A new student opens as their record, so staff see what was saved (the list is sorted by NIM and may not show it)
      if (!current) toast.success(`${v.name} ditambahkan`)
      else toast.success(move?.toast ? `Data ${v.name} disimpan; ${move.toast}` : `Data ${v.name} disimpan`)
      setCurrent(saved)
      form.reset(valuesOf(saved))
      setEditing(false)
    },
    onError: (e) => {
      // SAME_PROGRAM comes from a Program or Jurusan change, or from a Keluar record put back to another status
      const programChanged = form.getFieldState('level').isDirty || form.getFieldState('jurusanId').isDirty
      // PLACEMENT_REQUIRED goes under the status the user just picked; a Lulus student's form has no status field, so
      // there it goes under Tempat OJT. Focus moves to the field, which may be below the fold.
      const field = e instanceof ApiError ? ({ NIM_TAKEN: 'nim', NIK_TAKEN: 'nik', PROGRAM_HAS_CLASSES: 'level', CAME_FROM_NOT_LOWER: 'cameFromLevel', CAME_FROM_CONTINUED: 'cameFromLevel', EMAIL_TAKEN: 'email', STATUS_REASON_REQUIRED: 'statusReason', PLACEMENT_REQUIRED: graduated ? 'ojtPartnerId' : 'status', PROGRAM_LOCKED: 'level', SAME_PROGRAM: programChanged ? 'level' : 'status', COHORT_MISMATCH: 'cohortId', NO_ACTIVE_TERM: 'cohortId', PARTNER_NOT_FOUND: 'ojtPartnerId', NOT_A_LECTURER: 'supervisorId', PAID_OVER_TOTAL: 'paidAmount', TOTAL_FEE_MISSING: 'paidAmount' } as const)[e.code] : undefined
      if (field) form.setError(field, { message: e.message }, { shouldFocus: true })
      // A rule only the API knows (a No HP it won't take, say): show it under the field it names
      else if (e instanceof ApiError && e.code === 'VALIDATION_ERROR' && serverField(e.details)) form.setError(serverField(e.details)!, { message: 'Isian ini tidak valid' })
      else toast.error(e.message)
    },
  })

  const text = (name: 'nim' | 'nik' | 'angkatan' | 'name' | 'email' | 'phone' | 'statusReason' | 'statusSince', label: string, className?: string, inputMode?: 'numeric', type?: 'date', extra: { required?: boolean; hint?: string; min?: string; max?: string } = {}) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>
            {label}
            {extra.required && <span aria-hidden className="text-destructive"> *</span>}
          </FieldLabel>
          <Input {...field} id={name} type={type} min={extra.min} max={extra.max} className={className} inputMode={inputMode} aria-required={extra.required} aria-invalid={fieldState.invalid} />
          {extra.hint && <FieldDescription>{extra.hint}</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )

  const select = (
    name: 'gender' | 'status' | 'intakeYear' | 'level' | 'cameFromLevel' | 'jurusanId' | 'cohortId' | 'ojtPartnerId' | 'supervisorId',
    label: string,
    options: { value: string; label: string }[],
    onChange?: () => void,
    placeholder?: string,
    disabled?: boolean,
    required?: boolean,
  ) => <SelectField control={form.control} name={name} label={label} options={options} onChange={onChange} placeholder={placeholder} disabled={disabled} required={required} />

  // After upload, Batalkan lulus, Lanjut program, Batalkan keluar wisuda or Status alumni the action has succeeded: close its dialog, refresh the table, then show the fresh student.
  // A failed reload leaves the panel as it was.
  // Lanjut program and Batalkan lanjut program hand back the entry to show (the new one, or the earlier one, since the cancelled one is gone): it is shown as it is, with no fetch of an id that may no longer exist.
  const reload = async (shown?: Student, goneId?: string) => {
    setAction(null)
    qc.invalidateQueries({ queryKey: ['students'], predicate: (q) => q.queryKey[1] !== goneId })
    onSaved?.()
    if (shown) {
      setCurrent(shown)
      form.reset(valuesOf(shown))
      return
    }
    if (!current) return
    try {
      const fresh = unwrap(await api.GET('/api/students/{id}', { params: { path: { id: current.id } } }))
      setCurrent(fresh)
      form.reset(valuesOf(fresh))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Gagal memuat data mahasiswa')
    }
  }

  const restoreWisuda = useMutation({
    mutationFn: async (id: string) => unwrap(await api.POST('/api/graduation-candidates/cancel-removal', { body: { studentProfileId: id } })),
    onSuccess: () => {
      toast.success('Keluar wisuda dibatalkan: mahasiswa kembali Bisa wisuda')
      void reload()
    },
    onError: (e) => {
      toast.error(e.message)
      setAction(null)
    },
  })

  // Batal on a record drops the changes and goes back to its detail; on Tambah it closes the panel
  const cancel = () => {
    if (!current) return onClose()
    form.reset(valuesOf(current))
    setEditing(false)
  }

  return (
    // Reading a record is non-modal: no backdrop, so the list stays readable and another row can be clicked straight away.
    // While the form is open it is modal, so a stray click on the list, the search box or a toast can't throw the typing away.
    // While a save is under way the panel stays: closing it would not stop the save, only hide how it ended
    <Sheet open modal={editing} onOpenChange={(open) => !open && !save.isPending && onClose()}>
      {/* A new student has no description line; the explicit undefined tells Radix that's intended. */}
      <SheetContent
        className="gap-0 sm:max-w-md"
        {...(current ? {} : { 'aria-describedby': undefined })}
        // The action dialogs open over the non-modal panel; without this, their focus and clicks would close it
        onInteractOutside={(e) => (action || editing) && e.preventDefault()}
        // Only Batal, Simpan or the ✕ leave a form being filled in
        onEscapeKeyDown={(e) => editing && e.preventDefault()}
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
            <StudentDetail student={current} actions={{ onEdit: edit('nim'), onEditStatus: edit('status'), onUpload: () => setAction('upload'), onCancelLulus: () => setAction('cancel'), onContinue: () => setAction('continue'), onCancelContinue: () => setAction('cancelContinue'), onRestoreWisuda: () => setAction('restore'), onAlumni: () => setAction('alumni') }} />
            <SheetFooter className="flex-row justify-end border-t">
              <Button type="button" variant="outline" onClick={onClose}>
                Tutup
              </Button>
              <Button type="button" onClick={edit('nim')}>
                <PencilIcon />
                Ubah data
              </Button>
            </SheetFooter>
          </div>
        ) : (
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup className="flex-1 overflow-y-auto p-4">
            <p className="text-xs text-muted-foreground">
              Kolom bertanda <span className="text-destructive">*</span> wajib diisi; yang lain boleh dikosongkan.
            </p>
            <FieldSet>
              <FieldLegend>Identitas</FieldLegend>
              <FieldGroup>
                {text('nim', 'NIM', 'font-mono', undefined, undefined, { required: true })}
                {text('nik', 'NIK', 'font-mono', 'numeric', undefined, { hint: '16 angka sesuai KTP' })}
                {text('name', 'Nama lengkap', undefined, undefined, undefined, { required: true })}
                {select('gender', 'Gender', [
                  { value: 'l', label: GENDER_LABELS.l },
                  { value: 'p', label: GENDER_LABELS.p },
                ], undefined, undefined, undefined, true)}
              </FieldGroup>
            </FieldSet>
            <FieldSeparator />
            <FieldSet>
              <FieldLegend>Akademik</FieldLegend>
              <FieldGroup>
                {!graduated && (
                  <>
                    {select('status', 'Status perkuliahan', MANUAL_STATUSES.map((s) => ({ value: s, label: STUDENT_STATUS_LABELS[s] })), statusChanged, undefined, undefined, true)}
                    {away && text('statusReason', `Alasan ${STUDENT_STATUS_LABELS[status].toLowerCase()}`, undefined, undefined, undefined, { required: true })}
                    {text('statusSince', 'Sejak', undefined, undefined, 'date', { min: '2000-01-01', max: todayWita(), hint: 'Hari ini atau sebelumnya: status dicatat pada hari mulainya' })}
                  </>
                )}
                <div className="grid grid-cols-2 gap-4">
                  {select('intakeYear', 'Tahun masuk', (YEARS.includes(current?.intakeYear ?? 0) || !current ? YEARS : [...YEARS, current.intakeYear].sort((a, b) => b - a)).map((y) => ({ value: String(y), label: String(y) })), clearCohort, undefined, undefined, true)}
                  {text('angkatan', 'Angkatan', undefined, 'numeric', undefined, { required: true, hint: 'Nomor angkatan, contoh 26' })}
                </div>
                {select('jurusanId', 'Jurusan', (jurusan.data?.items ?? []).map((j) => ({ value: j.id, label: `${j.code} - ${j.name}` })), clearCohort, 'Pilih jurusan', graduated, true)}
                <div className="grid grid-cols-2 gap-4">
                  {select('level', 'Program', LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] })), programChosen, undefined, graduated, true)}
                  {/* A Naik program entry never sits in a kelas again (the API answers PROGRAM_LOCKED) */}
                  {select('cohortId', 'Kelas', [{ value: NO_COHORT, label: 'Tanpa kelas' }, ...cohortOptions.map((c) => ({ value: c.id, label: c.name }))], undefined, undefined, !ready || current?.status === 'naik_program')}
                </div>
                {showOrigin && select('cameFromLevel', 'Asal', [{ value: NO_ORIGIN, label: 'Baru' }, ...levelsBelow(level as StudentFormValues['level']).map((l) => ({ value: l, label: `Lanjut dari ${LEVEL_LABELS[l]}` }))], undefined, undefined, !level)}
                {ready && cohorts.isSuccess && cohortOptions.length === 0 && (
                  <FieldDescription>Belum ada kelas untuk {jurusan.data?.items.find((j) => j.id === jurusanId)?.code} {LEVEL_LABELS[level as StudentFormValues['level']]} {year}. Buat dulu di halaman Kelas bila perlu.</FieldDescription>
                )}
                {move && <FieldDescription>{move.note}</FieldDescription>}
                {graduated && <FieldDescription>Program dan jurusan mahasiswa yang sudah Lulus atau Naik program tidak bisa diubah. Untuk program berikutnya, gunakan Lanjut program.</FieldDescription>}
              </FieldGroup>
            </FieldSet>
            <FieldSeparator />
            <FieldSet>
              <FieldLegend>OJT dan pembimbing</FieldLegend>
              <FieldGroup>
                {select('ojtPartnerId', 'Tempat OJT', [...(placementKept ? [] : [{ value: NO_PARTNER, label: 'Tanpa tempat OJT' }]), ...partnerOptions.map((p) => ({ value: p.id, label: p.name }))], undefined, 'Pilih tempat OJT')}
                {select('supervisorId', 'Dosen pembimbing', [...(placementKept ? [] : [{ value: NO_SUPERVISOR, label: 'Tanpa pembimbing' }]), ...lecturerOptions.map((l) => ({ value: l.id, label: l.name }))], undefined, 'Pilih dosen pembimbing')}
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
                {text('phone', 'No HP', undefined, undefined, undefined, { required: true })}
              </FieldGroup>
            </FieldSet>
          </FieldGroup>
          <SheetFooter className="flex-row justify-end border-t">
            <Button type="button" variant="outline" disabled={save.isPending} onClick={cancel}>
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
      {current && action === 'cancelContinue' && <CancelContinueDialog student={current} onDone={(s) => void reload(s, current.id)} onClose={() => setAction(null)} />}
      {current && action === 'continue' && <ContinueProgramDialog student={current} onDone={(s) => void reload(s)} onClose={() => setAction(null)} />}
      {current && action === 'restore' && (
        <ConfirmDialog
          title="Batalkan keluar wisuda?"
          description={`${current.name} kembali berstatus Bisa wisuda: masuk gelombang yang terbuka, atau menunggu gelombang berikutnya. Tanda bayar biaya wisudanya tetap.`}
          confirmLabel="Batalkan keluar wisuda"
          pending={restoreWisuda.isPending}
          onConfirm={() => restoreWisuda.mutate(current.id)}
          onClose={() => setAction(null)}
        />
      )}
      {current && action === 'alumni' && <AlumniDialog target={{ ids: [current.id] }} student={current} onDone={() => void reload()} onClose={() => setAction(null)} />}
    </Sheet>
  )
}

// The record read-only, in the form's sections and labels, so Ubah keeps every field where it was.
function StudentDetail({ student: s, actions }: { student: Student; actions: StudentRecordActions }) {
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
        { label: 'Asal', value: originLabel(s.origin) },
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
      <StudentRecord student={s} actions={actions} />
      <DetailSections sections={sections} />
      <ProgramHistory student={s} />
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

// A rupiah input; with `stamp`, it also says when the amounts last changed and by whom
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
