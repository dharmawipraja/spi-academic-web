import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useCohorts } from '@/features/master/lookups'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { STUDENT_STATUS_LABELS } from '@/lib/labels'

export type Student = components['schemas']['StudentSummary']

const STATUSES = ['aktif', 'cuti', 'lulus', 'keluar'] as const
const schema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi'),
  email: z.union([z.literal(''), z.email('Email tidak valid')]),
  phone: z.string().trim(),
  cohortId: z.string().min(1, 'Kelas wajib dipilih'),
  nim: z.string().trim(),
  status: z.enum(STATUSES),
})
type Values = z.infer<typeof schema>

// Creates a student when `student` is absent, otherwise edits it.
export function StudentFormDialog({
  student,
  onClose,
  onCreated,
}: {
  student?: Student
  onClose: () => void
  onCreated?: (r: { nim: string; temporaryPassword: string }) => void
}) {
  const qc = useQueryClient()
  // An existing student can only move between cohorts of the same jurusan and level.
  const cohorts = useCohorts(student ? { jurusanId: student.jurusan.id, level: student.level } : undefined)
  const save = useMutation({
    mutationFn: async (v: Values) => {
      const email = v.email || null
      const phone = v.phone || null
      if (student) {
        return unwrap(
          await api.PATCH('/api/students/{id}', {
            params: { path: { id: student.id } },
            body: { name: v.name, email, phone, cohortId: v.cohortId, status: v.status },
          }),
        )
      }
      return unwrap(await api.POST('/api/students', { body: { name: v.name, email, phone, cohortId: v.cohortId, nim: v.nim || undefined } }))
    },
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['students'] })
      if ('temporaryPassword' in r) onCreated?.({ nim: r.student.nim, temporaryPassword: r.temporaryPassword })
      else onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: student?.name ?? '',
      email: student?.email ?? '',
      phone: student?.phone ?? '',
      cohortId: student?.cohort?.id ?? '',
      nim: '',
      status: student?.status ?? 'aktif',
    },
  })

  const text = (name: 'name' | 'email' | 'phone' | 'nim', label: string, hint?: string) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input {...field} id={name} aria-invalid={fieldState.invalid} />
          {hint && <FieldDescription>{hint}</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{student ? 'Ubah Mahasiswa' : 'Tambah Mahasiswa'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {text('name', 'Nama')}
            {text('email', 'Email (opsional)')}
            {text('phone', 'No HP (opsional)')}
            <Controller
              name="cohortId"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="cohortId">Kelas</FieldLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="cohortId" aria-invalid={fieldState.invalid}>
                      <SelectValue placeholder="Pilih kelas" />
                    </SelectTrigger>
                    <SelectContent>
                      {cohorts.data?.items.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            {student ? (
              <Controller
                name="status"
                control={form.control}
                render={({ field }) => (
                  <Field>
                    <FieldLabel htmlFor="status">Status</FieldLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {STUDENT_STATUS_LABELS[s]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
            ) : (
              text('nim', 'NIM (opsional)', 'Kosongkan agar NIM dibuat otomatis')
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
