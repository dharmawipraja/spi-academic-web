import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouteContext, useRouter } from '@tanstack/react-router'
import { PencilIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { type DetailSection, DetailSections, Empty } from '@/components/detail-sections'
import { DiscardDialog } from '@/components/unsaved-changes'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { RoleChecklist } from '@/features/users/user-form-dialog'
import { type CourseRef, CourseMultiPicker } from './course-multi-picker'
import { ApiError, api, unwrap } from '@/lib/api/client'
import { refreshMe } from '@/lib/auth'
import { phoneOk } from '@/lib/student-form'
import type { components } from '@/lib/api/schema'
import { EMPLOYEE_ROLES, ROLE_LABELS } from '@/lib/roles'

export type Employee = components['schemas']['EmployeeSummary']
export type Created = { email: string; temporaryPassword: string; emailStatus: components['schemas']['EmployeeCreated']['emailStatus'] }

const schema = z.object({
  // The API's limits (fields.ts, employees/routes.ts), so a refusal marks the field instead of a bare toast
  name: z.string().trim().min(1, 'Nama wajib diisi').max(200, 'Nama maksimal 200 karakter'),
  email: z.string().trim().max(200, 'Email maksimal 200 karakter').pipe(z.email('Email tidak valid')),
  phone: z.string().trim().refine((v) => v === '' || phoneOk(v), 'Nomor HP tidak valid'),
  employeeNumber: z.string().trim().max(50, 'NIP maksimal 50 karakter'),
  position: z.string().trim().max(200, 'Jabatan maksimal 200 karakter'),
  roles: z.array(z.string()),
  courses: z.array(z.custom<CourseRef>()),
  sendEmail: z.boolean(),
})
type Values = z.infer<typeof schema>
// An account stored without an email may be saved without one; a stored email can be changed but not blanked
const noEmailSchema = schema.extend({ email: z.string().trim().max(200, 'Email maksimal 200 karakter').refine((v) => v === '' || z.email().safeParse(v).success, 'Email tidak valid') })

const valuesOf = (e?: Employee): Values => ({
  name: e?.name ?? '',
  email: e?.email ?? '',
  phone: e?.phone ?? '',
  employeeNumber: e?.employeeNumber ?? '',
  position: e?.position ?? '',
  roles: [],
  courses: e?.courses ?? [],
  sendEmail: true,
})

export const RoleBadges = ({ roles }: { roles: Employee['roles'] }) => (
  <div className="flex flex-wrap gap-1">
    {roles.map((r) => (
      <Badge key={r} variant="secondary">
        {ROLE_LABELS[r]}
      </Badge>
    ))}
  </div>
)

export const StatusBadge = ({ active }: { active: boolean }) => <Badge variant={active ? 'secondary' : 'outline'}>{active ? 'Aktif' : 'Nonaktif'}</Badge>

// Without `employee` it opens as the Tambah form. With one, it shows the record read-only first;
// Admin Sistem can turn the same panel into the form with Ubah. A side panel keeps the list in view beside it.
export function EmployeeFormDialog({
  employee,
  canManage,
  onClose,
  onCreated,
  onDirtyChange,
}: {
  employee?: Employee
  canManage: boolean
  onClose: () => void
  onCreated: (r: Created) => void
  // Told whether typed changes are unsaved, so the page can ask before another row or Tambah replaces the panel
  onDirtyChange?: (dirty: boolean) => void
}) {
  const qc = useQueryClient()
  const router = useRouter()
  const { me } = useRouteContext({ from: '/_auth' })
  // The record as last saved here, so the detail view doesn't wait for the list to refetch
  const [current, setCurrent] = useState(employee)
  const [editing, setEditing] = useState(!employee)
  const form = useForm<Values>({ resolver: zodResolver(current && current.email === null ? noEmailSchema : schema), defaultValues: valuesOf(employee) })
  // Staf Akademik sets a dosen's mata kuliah and status; Admin Sistem too, besides everything else
  const isAdmin = me.roles.includes('admin_sistem')
  const mayDosen = isAdmin || me.roles.includes('staf_akademik')
  const [coursesDirty, setCoursesDirty] = useState(false)
  const [confirmOff, setConfirmOff] = useState(false)
  const dirty = (editing && form.formState.isDirty) || coursesDirty
  const pickedRoles = useWatch({ control: form.control, name: 'roles' })
  const [asking, setAsking] = useState(false)
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange])
  // Gone means nothing is left unsaved, whichever way the panel closed
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])
  // Ubah unmounts the button that had focus, so move it to the first field
  useEffect(() => {
    if (editing && current) form.setFocus('name')
  }, [editing, current, form])

  const save = useMutation({
    mutationFn: async (v: Values) => {
      if (current) {
        // An emptied optional field clears it; roles and the account status are set on the Pengguna page.
        return unwrap(
          await api.PATCH('/api/employees/{userId}', {
            params: { path: { userId: current.userId } },
            body: { name: v.name, email: v.email || undefined, phone: v.phone || null, employeeNumber: v.employeeNumber || null, position: v.position || null },
          }),
        )
      }
      return unwrap(
        await api.POST('/api/employees', {
          body: {
            name: v.name,
            email: v.email,
            phone: v.phone || undefined,
            employeeNumber: v.employeeNumber || undefined,
            position: v.position || undefined,
            roles: v.roles as Employee['roles'],
            courseIds: v.roles.includes('dosen') ? v.courses.map((c) => c.id) : undefined,
            sendEmail: v.sendEmail,
          },
        }),
      )
    },
    onSuccess: (r, v) => {
      qc.invalidateQueries({ queryKey: ['employees'] })
      if ('temporaryPassword' in r) return onCreated({ email: r.employee.email ?? '', temporaryPassword: r.temporaryPassword, emailStatus: r.emailStatus })
      toast.success(`Data ${v.name} disimpan`)
      if (r.userId === me.id) void refreshMe(router)
      setCurrent(r)
      form.reset(valuesOf(r))
      setEditing(false)
    },
    onError: (e) => {
      const field = e instanceof ApiError ? ({ EMAIL_TAKEN: 'email', EMPLOYEE_NUMBER_TAKEN: 'employeeNumber' } as const)[e.code] : undefined
      if (field) form.setError(field, { message: e.message })
      else toast.error(e.message)
    },
  })

  // A saved record from the mata kuliah or status actions: the detail shows it, and the list and dosen pickers refetch
  const saved = (r: Employee, message: string) => {
    qc.invalidateQueries({ queryKey: ['employees'] })
    qc.invalidateQueries({ queryKey: ['lecturers'] })
    toast.success(message)
    setCurrent(r)
    form.reset(valuesOf(r))
  }
  const setStatus = useMutation({
    mutationFn: async (isActive: boolean) =>
      unwrap(await api.PATCH('/api/employees/{userId}/status', { params: { path: { userId: current!.userId } }, body: { isActive } })),
    onSuccess: (r) => {
      setConfirmOff(false)
      saved(r, `${r.name} ${r.isActive ? 'diaktifkan' : 'dinonaktifkan'}`)
    },
    onError: (e) => {
      setConfirmOff(false)
      toast.error(e.message)
    },
  })
  // Nonaktif ends the whole login, so Staf Akademik may switch only a dosen-only account (the API says the same)
  const statusLocked = !!current && !isAdmin && !(current.roles.length === 1 && current.roles[0] === 'dosen')
  // Admin Sistem switches any employee but themselves; Staf Akademik sees the button on dosen (greyed when locked)
  const showStatus = !!current && current.userId !== me.id && (isAdmin || (mayDosen && current.roles.includes('dosen')))

  // Batal on a record drops the changes and goes back to its detail; on Tambah it closes the panel
  const cancel = () => {
    if (!current) return onClose()
    form.reset(valuesOf(current))
    setEditing(false)
  }

  const text = (name: 'name' | 'email' | 'phone' | 'employeeNumber' | 'position', label: string, className?: string) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input {...field} id={name} className={className} aria-invalid={fieldState.invalid} />
          {/* The API ends a temporary password not yet used when the email changes (SAK-72) */}
          {name === 'email' && current && <FieldDescription>Mengganti email akun yang belum pernah masuk membatalkan kata sandi sementaranya. Reset Kata Sandi lagi di Pengguna.</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )

  return (
    // Non-modal: no blurring backdrop, so the list stays readable and another row can be clicked straight away.
    // Escape and the close button ask first while typed changes are unsaved.
    <Sheet open modal={false} onOpenChange={(open) => !open && (dirty ? setAsking(true) : onClose())}>
      {/* A new employee has no description line; the explicit undefined tells Radix that's intended. */}
      <SheetContent
        className="gap-0 sm:max-w-md"
        // A click outside would drop unsaved changes without a word; the page asks when that click opens another row
        // Its own confirm dialog takes focus outside the panel, which would otherwise close it (and the dialog with it)
        onInteractOutside={(e) => (dirty || confirmOff) && e.preventDefault()}
        {...(current ? {} : { 'aria-describedby': undefined })}
        // A record opens with focus on the panel itself; only Tambah starts in the first field.
        onOpenAutoFocus={(e) => {
          if (!employee) return
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
      >
        <SheetHeader className="border-b pr-12">
          <SheetTitle>{current ? current.name : 'Tambah Pegawai'}</SheetTitle>
          {current && (
            <SheetDescription className="flex items-center gap-2">
              <StatusBadge active={current.isActive} />
              {current.position && <span>{current.position}</span>}
              {editing && <span className="text-xs">· Sedang diubah</span>}
            </SheetDescription>
          )}
        </SheetHeader>
        {current && !editing ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <EmployeeDetail
              employee={current}
              courses={mayDosen && current.roles.includes('dosen') ? <CoursesEditor employee={current} onDirtyChange={setCoursesDirty} onSaved={(r) => saved(r, `Mata kuliah ${r.name} disimpan`)} /> : undefined}
            />
            {showStatus && statusLocked && <p className="px-4 pb-2 text-xs text-muted-foreground">Status akun ini diubah oleh Admin Sistem</p>}
            <SheetFooter className="flex-row flex-wrap justify-end border-t">
              {showStatus && (
                <Button
                  type="button"
                  variant="outline"
                  className="mr-auto"
                  disabled={statusLocked || setStatus.isPending}
                  onClick={() => (current.isActive ? setConfirmOff(true) : setStatus.mutate(true))}
                >
                  {current.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                </Button>
              )}
              {/* An unsaved mata kuliah change asks first, like Escape and the close button */}
              <Button type="button" variant="outline" onClick={() => (dirty ? setAsking(true) : onClose())}>
                Tutup
              </Button>
              {canManage && (
                // Ubah would drop an unsaved mata kuliah change; Simpan or Batal it first
                <Button type="button" disabled={coursesDirty} onClick={() => setEditing(true)}>
                  <PencilIcon />
                  Ubah
                </Button>
              )}
            </SheetFooter>
          </div>
        ) : (
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={form.handleSubmit((v) => {
              if (!current && v.roles.length === 0) return form.setError('roles', { message: 'Pilih minimal satu peran' })
              save.mutate(v)
            })}
            noValidate
          >
            <FieldGroup className="flex-1 overflow-y-auto p-4">
              <FieldSet>
                <FieldLegend>Identitas</FieldLegend>
                <FieldGroup>
                  {text('name', 'Nama')}
                  {text('employeeNumber', 'NIP (opsional)', 'font-mono')}
                </FieldGroup>
              </FieldSet>
              <FieldSeparator />
              <FieldSet>
                <FieldLegend>Pekerjaan</FieldLegend>
                <FieldGroup>
                  {text('position', 'Jabatan (opsional)')}
                  {current ? (
                    <FieldDescription>Peran dan status akun diatur di menu Pengguna</FieldDescription>
                  ) : (
                    <Controller
                      name="roles"
                      control={form.control}
                      render={({ field, fieldState }) => (
                        <RoleChecklist value={field.value} onChange={field.onChange} error={fieldState.error} options={EMPLOYEE_ROLES} />
                      )}
                    />
                  )}
                  {!current && pickedRoles.includes('dosen') && (
                    <Controller
                      name="courses"
                      control={form.control}
                      render={({ field }) => (
                        <Field>
                          <FieldLabel htmlFor="courses">Mata kuliah yang diajar (opsional)</FieldLabel>
                          <CourseMultiPicker id="courses" value={field.value} onChange={field.onChange} />
                        </Field>
                      )}
                    />
                  )}
                </FieldGroup>
              </FieldSet>
              <FieldSeparator />
              <FieldSet>
                <FieldLegend>Kontak</FieldLegend>
                <FieldGroup>
                  {text('email', 'Email')}
                  {text('phone', 'No HP (opsional)')}
                  {!current && (
                    <Controller
                      name="sendEmail"
                      control={form.control}
                      render={({ field }) => (
                        <Field orientation="horizontal">
                          <Checkbox id="sendEmail" checked={field.value} onCheckedChange={(c) => field.onChange(c === true)} />
                          <FieldLabel htmlFor="sendEmail" className="font-normal">
                            Kirim kata sandi sementara ke email ini
                          </FieldLabel>
                        </Field>
                      )}
                    />
                  )}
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
      {asking && <DiscardDialog onConfirm={onClose} onClose={() => setAsking(false)} />}
      {confirmOff && current && (
        <ConfirmDialog
          title={`Nonaktifkan ${current.name}?`}
          description={`${current.name} tidak bisa masuk lagi sampai diaktifkan kembali.`}
          confirmLabel="Nonaktifkan"
          pending={setStatus.isPending}
          onConfirm={() => setStatus.mutate(false)}
          onClose={() => setConfirmOff(false)}
        />
      )}
    </Sheet>
  )
}

// A dosen's mata kuliah, with Ubah turning the row into the picker; saved as a whole with Simpan
function CoursesEditor({ employee, onSaved, onDirtyChange }: { employee: Employee; onSaved: (r: Employee) => void; onDirtyChange: (dirty: boolean) => void }) {
  const [draft, setDraft] = useState<CourseRef[] | null>(null)
  const dirty = draft !== null && draft.map((c) => c.id).join() !== employee.courses.map((c) => c.id).join()
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange(false), [onDirtyChange])
  const save = useMutation({
    mutationFn: async (next: CourseRef[]) =>
      unwrap(await api.PUT('/api/employees/{userId}/courses', { params: { path: { userId: employee.userId } }, body: { courseIds: next.map((c) => c.id) } })),
    onSuccess: (r) => {
      setDraft(null)
      onSaved(r)
    },
    onError: (e) => toast.error(e.message),
  })
  if (draft === null) {
    return (
      <div className="flex flex-wrap items-center gap-1">
        {employee.courses.length ? <CourseCodes courses={employee.courses} /> : <Empty />}
        <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(employee.courses)}>
          <PencilIcon />
          Ubah mata kuliah
        </Button>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <CourseMultiPicker value={draft} onChange={setDraft} disabled={save.isPending} />
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={save.isPending} onClick={() => save.mutate(draft)}>
          Simpan
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={save.isPending} onClick={() => setDraft(null)}>
          Batal
        </Button>
      </div>
    </div>
  )
}

const CourseCodes = ({ courses }: { courses: CourseRef[] }) => (
  <div className="flex flex-wrap gap-1">
    {courses.map((c) => (
      <Badge key={c.id} variant="secondary" className="font-mono" title={c.name}>
        {c.code}
      </Badge>
    ))}
  </div>
)

// `courses` replaces the Mata kuliah value with an editor for those who may change it
function EmployeeDetail({ employee: e, courses }: { employee: Employee; courses?: React.ReactNode }) {
  const sections: DetailSection[] = [
    {
      title: 'Identitas',
      rows: [
        { label: 'Nama', value: e.name },
        { label: 'NIP', value: e.employeeNumber ? <span className="font-mono">{e.employeeNumber}</span> : <Empty /> },
      ],
    },
    {
      title: 'Pekerjaan',
      rows: [
        { label: 'Jabatan', value: e.position ?? <Empty /> },
        { label: 'Peran', value: <RoleBadges roles={e.roles} /> },
        ...(e.roles.includes('dosen') ? [{ label: 'Mata kuliah', value: courses ?? (e.courses.length ? <CourseCodes courses={e.courses} /> : <Empty />) }] : []),
        { label: 'Status akun', value: <StatusBadge active={e.isActive} /> },
      ],
    },
    {
      title: 'Kontak',
      rows: [
        { label: 'Email', value: e.email ?? <Empty /> },
        { label: 'No HP', value: e.phone ?? <Empty /> },
      ],
    },
  ]
  return <DetailSections sections={sections} />
}
