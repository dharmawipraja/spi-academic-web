import { zodResolver } from '@hookform/resolvers/zod'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { LogoutButton } from '@/components/logout-button'
import { PasswordInput } from '@/components/password-input'
import { changePassword, meQueryOptions } from '@/lib/auth'
import { resolveAccess } from '@/lib/guards'
import { homePathForRoles } from '@/lib/portals'

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Kata sandi lama wajib diisi'),
    newPassword: z.string().min(8, 'Kata sandi baru minimal 8 karakter'),
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, { path: ['confirm'], message: 'Kata sandi tidak sama' })

const fields = [
  ['currentPassword', 'Kata sandi lama', 'current-password'],
  ['newPassword', 'Kata sandi baru', 'new-password'],
  ['confirm', 'Ulangi kata sandi baru', 'new-password'],
] as const

export const Route = createFileRoute('/ganti-password')({
  beforeLoad: async ({ context, location }) => {
    const r = resolveAccess(await context.queryClient.ensureQueryData(meQueryOptions), location.pathname)
    if (r) throw redirect({ href: r.redirect })
  },
  component: ChangePasswordPage,
})

function ChangePasswordPage() {
  const router = useRouter()
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } })

  const onSubmit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    try {
      await changePassword(currentPassword, newPassword)
      const me = await router.options.context.queryClient.ensureQueryData(meQueryOptions)
      await router.navigate({ href: homePathForRoles(me!.roles) })
    } catch (e) {
      form.setError('root', { message: e instanceof Error ? e.message : 'Terjadi kesalahan. Coba lagi.' })
    }
  })

  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Ganti Kata Sandi</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} noValidate>
            <FieldGroup>
              {fields.map(([name, label, autoComplete]) => (
                <Controller
                  key={name}
                  name={name}
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={name}>{label}</FieldLabel>
                      <PasswordInput {...field} id={name} autoComplete={autoComplete} aria-invalid={fieldState.invalid} />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
              ))}
              <FieldError errors={[form.formState.errors.root]} />
              <Button type="submit" disabled={form.formState.isSubmitting}>
                Simpan
              </Button>
              {/* Every page sends a user with a temporary password here, so without Keluar a shared computer stays signed in to
                  their account (SAK-57) */}
              <LogoutButton type="button" variant="outline" />
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
