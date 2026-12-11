import { zodResolver } from '@hookform/resolvers/zod'
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/password-input'
import { login, meQueryOptions } from '@/lib/auth'
import { resolveAccess, safeRedirect } from '@/lib/guards'

const schema = z.object({
  identifier: z.string().trim().min(1, 'Email atau NIM wajib diisi'),
  password: z.string().min(1, 'Kata sandi wajib diisi'),
})

export const Route = createFileRoute('/login')({
  validateSearch: (s: Record<string, unknown>) => ({ redirect: safeRedirect(s.redirect) ?? undefined }),
  beforeLoad: async ({ context, location }) => {
    const r = resolveAccess(await context.queryClient.ensureQueryData(meQueryOptions), location.pathname)
    if (r) throw redirect({ href: r.redirect })
  },
  component: LoginPage,
})

function LoginPage() {
  const router = useRouter()
  const { redirect: back } = Route.useSearch()
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { identifier: '', password: '' } })

  const onSubmit = form.handleSubmit(async ({ identifier, password }) => {
    try {
      const me = await login(identifier, password)
      const next = resolveAccess(me, '/login')?.redirect
      // A pending password change or a missing role overrides the page the user wanted.
      await router.navigate({ href: me.mustChangePassword ? next! : (back ?? next!) })
    } catch (e) {
      form.setError('root', { message: e instanceof Error ? e.message : 'Terjadi kesalahan. Coba lagi.' })
    }
  })

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-4">
      <img src="/spi-logo-full.webp" alt="SPI Portal, Sekolah Perhotelan Internasional" className="h-20 w-auto" />
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Masuk</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} noValidate>
            <FieldGroup>
              <Controller
                name="identifier"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="identifier">Email atau NIM</FieldLabel>
                    <Input {...field} id="identifier" autoComplete="username" aria-invalid={fieldState.invalid} />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
              <Controller
                name="password"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="password">Kata sandi</FieldLabel>
                    <PasswordInput {...field} id="password" autoComplete="current-password" aria-invalid={fieldState.invalid} />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
              <FieldError errors={[form.formState.errors.root]} />
              <Button type="submit" disabled={form.formState.isSubmitting}>
                Masuk
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
