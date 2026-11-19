import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouteContext, useRouter } from '@tanstack/react-router'
import { PencilIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { type DetailSection, DetailSections, Empty } from '@/components/detail-sections'
import { DiscardDialog } from '@/components/unsaved-changes'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSeparator, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { RoleChecklist } from '@/features/users/user-form-dialog'
import { ApiError, api, unwrap } from '@/lib/api/client'
import { refreshMe } from '@/lib/auth'
import type { components } from '@/lib/api/schema'
import { EMPLOYEE_ROLES, ROLE_LABELS } from '@/lib/roles'

export type Employee = components['schemas']['EmployeeSummary']
export type Created = { email: string; temporaryPassword: string; emailStatus: components['schemas']['EmployeeCreated']['emailStatus'] }

const schema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi'),
  email: z.email('Email tidak valid'),
  phone: z.string().trim(),
  employeeNumber: z.string().trim(),
  position: z.string().trim(),
  roles: z.array(z.string()),
  sendEmail: z.boolean(),
})
type Values = z.infer<typeof schema>

const valuesOf = (e?: Employee): Values => ({
  name: e?.name ?? '',
  email: e?.email ?? '',
  phone: e?.phone ?? '',
  employeeNumber: e?.employeeNumber ?? '',
  position: e?.position ?? '',
  roles: [],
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
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: valuesOf(employee) })
  const dirty = editing && form.formState.isDirty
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
            body: { name: v.name, email: v.email, phone: v.phone || null, employeeNumber: v.employeeNumber || null, position: v.position || null },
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
        onInteractOutside={(e) => dirty && e.preventDefault()}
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
            <EmployeeDetail employee={current} />
            <SheetFooter className="flex-row justify-end border-t">
              <Button type="button" variant="outline" onClick={onClose}>
                Tutup
              </Button>
              {canManage && (
                <Button type="button" onClick={() => setEditing(true)}>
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
    </Sheet>
  )
}

function EmployeeDetail({ employee: e }: { employee: Employee }) {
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
