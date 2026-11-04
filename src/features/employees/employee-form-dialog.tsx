import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { RoleChecklist } from '@/features/users/user-form-dialog'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { EMPLOYEE_ROLES } from '@/lib/roles'

export type Employee = components['schemas']['EmployeeSummary']

const schema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi'),
  email: z.email('Email tidak valid'),
  phone: z.string().trim(),
  employeeNumber: z.string().trim(),
  position: z.string().trim(),
  roles: z.array(z.string()),
})
type Values = z.infer<typeof schema>

// Creates an employee when `employee` is absent, otherwise edits it.
export function EmployeeFormDialog({
  employee,
  onClose,
  onCreated,
}: {
  employee?: Employee
  onClose: () => void
  onCreated?: (r: { email: string; temporaryPassword: string }) => void
}) {
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: async (v: Values) => {
      if (employee) {
        // An emptied optional field clears it; roles are not editable here.
        return unwrap(
          await api.PATCH('/api/employees/{userId}', {
            params: { path: { userId: employee.userId } },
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
          },
        }),
      )
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['employees'] })
      if ('temporaryPassword' in r) onCreated?.({ email: r.employee.email ?? '', temporaryPassword: r.temporaryPassword })
      else onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: employee?.name ?? '',
      email: employee?.email ?? '',
      phone: employee?.phone ?? '',
      employeeNumber: employee?.employeeNumber ?? '',
      position: employee?.position ?? '',
      roles: [],
    },
  })

  const text = (name: 'name' | 'email' | 'phone' | 'employeeNumber' | 'position', label: string) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input {...field} id={name} aria-invalid={fieldState.invalid} />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{employee ? 'Ubah Pegawai' : 'Tambah Pegawai'}</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit((v) => {
            if (!employee && v.roles.length === 0) return form.setError('roles', { message: 'Pilih minimal satu peran' })
            save.mutate(v)
          })}
          noValidate
        >
          <FieldGroup>
            {text('name', 'Nama')}
            {text('email', 'Email')}
            {text('phone', 'No HP (opsional)')}
            {text('employeeNumber', 'NIP (opsional)')}
            {text('position', 'Jabatan (opsional)')}
            {employee ? (
              <FieldDescription>Peran diatur di menu Pengguna</FieldDescription>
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
