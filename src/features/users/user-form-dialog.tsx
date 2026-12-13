import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouteContext, useRouter } from '@tanstack/react-router'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { api, unwrap } from '@/lib/api/client'
import { refreshMe } from '@/lib/auth'
import type { components } from '@/lib/api/schema'
import { EMPLOYEE_ROLES, ROLE_LABELS, type EmployeeRole, type Role } from '@/lib/roles'
import { type UserEditValues, userEditBody, userEditSchema, userEmail, userName } from '@/lib/user-form'

export type UserSummary = components['schemas']['UserSummary']

const createSchema = z.object({ name: userName, email: userEmail, roles: z.array(z.string()).min(1, 'Pilih minimal satu peran') })

const useInvalidateUsers = () => {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['users'] })
}
const onError = (e: Error) => toast.error(e.message)

// Creates a user when `user` is absent, otherwise edits it.
export function UserFormDialog({
  user,
  onClose,
  onCreated,
}: {
  user?: UserSummary
  onClose: () => void
  onCreated?: (temporaryPassword: string) => void
}) {
  const invalidate = useInvalidateUsers()
  const router = useRouter()
  const { me } = useRouteContext({ from: '/_auth' })
  const create = useMutation({
    mutationFn: async (body: { name: string; email: string; roles: EmployeeRole[] }) => unwrap(await api.POST('/api/users', { body })),
    onSuccess: (r) => {
      invalidate()
      onCreated?.(r.temporaryPassword)
    },
    onError,
  })
  const edit = useMutation({
    mutationFn: async (v: UserEditValues) =>
      unwrap(await api.PATCH('/api/users/{id}', { params: { path: { id: user!.id } }, body: userEditBody(v) })),
    onSuccess: () => {
      invalidate()
      if (user?.id === me.id) void refreshMe(router)
      onClose()
    },
    onError,
  })

  const form = useForm({
    resolver: zodResolver(user ? userEditSchema(!!user.email) : createSchema),
    defaultValues: user
      ? { name: user.name, email: user.email ?? '', isActive: user.isActive }
      : { name: '', email: '', roles: [] as string[] },
  })
  const pending = create.isPending || edit.isPending
  const onSubmit = form.handleSubmit((v) => {
    if (user) edit.mutate(v as UserEditValues)
    else create.mutate(v as { name: string; email: string; roles: EmployeeRole[] })
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{user ? 'Ubah Pengguna' : 'Tambah Pengguna'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Controller
              name="name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="name">Nama</FieldLabel>
                  <Input {...field} id="name" aria-invalid={fieldState.invalid} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              name="email"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="email">Email</FieldLabel>
                  <Input {...field} id="email" type="email" aria-invalid={fieldState.invalid} placeholder={user && !user.email ? 'Tanpa email: masuk dengan NIM' : undefined} />
                  {/* The API ends a temporary password not yet used when the email changes (SAK-72) */}
                  {user && <FieldDescription>Mengganti email akun yang belum pernah masuk membatalkan kata sandi sementaranya. Kirim yang baru lagi: Reset Kata Sandi untuk pegawai, Aktifkan akun login di Mahasiswa untuk mahasiswa.</FieldDescription>}
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            {user ? (
              <Controller
                name="isActive"
                control={form.control}
                render={({ field }) => (
                  <Field orientation="horizontal">
                    <Switch id="isActive" checked={field.value} onCheckedChange={field.onChange} />
                    <FieldLabel htmlFor="isActive">Aktif</FieldLabel>
                  </Field>
                )}
              />
            ) : (
              <Controller
                name="roles"
                control={form.control}
                render={({ field, fieldState }) => (
                  <RoleChecklist value={field.value ?? []} onChange={field.onChange} error={fieldState.error} options={EMPLOYEE_ROLES} />
                )}
              />
            )}
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={pending}>
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function RoleChecklist({
  value,
  onChange,
  error,
  options = Object.keys(ROLE_LABELS) as Role[],
}: {
  value: string[]
  onChange: (v: string[]) => void
  error?: { message?: string }
  options?: readonly Role[]
}) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel>Peran</FieldLabel>
      {options.map((role) => (
        <Field key={role} orientation="horizontal">
          <Checkbox
            id={`role-${role}`}
            checked={value.includes(role)}
            onCheckedChange={(c) => onChange(c ? [...value, role] : value.filter((r) => r !== role))}
          />
          <FieldLabel htmlFor={`role-${role}`} className="font-normal">
            {ROLE_LABELS[role]}
          </FieldLabel>
        </Field>
      ))}
      <FieldError errors={[error]} />
    </Field>
  )
}
