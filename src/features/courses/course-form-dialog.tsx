import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

export type Course = components['schemas']['Course']

const WEIGHTS = [
  ['kehadiran', 'Kehadiran'],
  ['tugas', 'Tugas'],
  ['sikap', 'Sikap'],
  ['praktik', 'Praktik'],
  ['ujian', 'Ujian'],
] as const

const weight = z.coerce.number().int('Harus bilangan bulat').min(0, 'Minimal 0').max(100, 'Maksimal 100')
const schema = z.object({
  code: z.string().trim().min(1, 'Kode mata kuliah wajib diisi'),
  name: z.string().trim().min(1, 'Nama bahasa Inggris wajib diisi'),
  nameIndonesian: z.string().trim().min(1, 'Nama bahasa Indonesia wajib diisi'),
  sks: z.coerce.number().int('SKS harus bilangan bulat').min(1, 'SKS harus angka 1 sampai 20').max(20, 'SKS harus angka 1 sampai 20'),
  kehadiran: weight,
  tugas: weight,
  sikap: weight,
  praktik: weight,
  ujian: weight,
})
type Values = z.input<typeof schema>

// Creates a course when `course` is absent, otherwise edits it.
export function CourseFormDialog({ course, onClose }: { course?: Course; onClose: () => void }) {
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: async (v: z.output<typeof schema>) => {
      const { kehadiran, tugas, sikap, praktik, ujian, ...rest } = v
      const body = { ...rest, weights: { kehadiran, tugas, sikap, praktik, ujian } }
      return course
        ? unwrap(await api.PATCH('/api/courses/{id}', { params: { path: { id: course.id } }, body }))
        : unwrap(await api.POST('/api/courses', { body }))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['courses'] })
      qc.invalidateQueries({ queryKey: ['curriculum-packages'] })
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const form = useForm<Values, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      code: course?.code ?? '',
      name: course?.name ?? '',
      nameIndonesian: course?.nameIndonesian ?? '',
      sks: course?.sks ?? 2,
      // SPI's default split (2026-11-27), as the API's DEFAULT_COURSE_WEIGHTS
      kehadiran: course?.weights.kehadiran ?? 20,
      tugas: course?.weights.tugas ?? 10,
      sikap: course?.weights.sikap ?? 10,
      praktik: course?.weights.praktik ?? 35,
      ujian: course?.weights.ujian ?? 25,
    },
  })
  const watched = useWatch({ control: form.control, name: ['kehadiran', 'tugas', 'sikap', 'praktik', 'ujian'] })
  const total = watched.reduce<number>((sum, w) => sum + (Number(w) || 0), 0)

  const text = (name: 'code' | 'name' | 'nameIndonesian' | 'sks' | (typeof WEIGHTS)[number][0], label: string, type = 'text') => (
    <Controller
      key={name}
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input {...field} value={field.value as string | number} id={name} type={type} aria-invalid={fieldState.invalid} />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{course ? 'Ubah Mata Kuliah' : 'Tambah Mata Kuliah'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {text('code', 'Kode mata kuliah')}
            {text('name', 'Nama (bahasa Inggris)')}
            {text('nameIndonesian', 'Nama (bahasa Indonesia)')}
            {text('sks', 'SKS', 'number')}
            <div className="grid grid-cols-2 gap-3">{WEIGHTS.map(([n, label]) => text(n, `Bobot ${label} (%)`, 'number'))}</div>
            <p className={total === 100 ? 'text-sm' : 'text-sm text-destructive'}>Jumlah bobot: {total}{total !== 100 && ' (harus 100)'}</p>
            {course && <p className="text-sm text-muted-foreground">Kelas kuliah yang sudah dibuat tetap memakai SKS dan bobot lamanya; perubahan SKS dan bobot berlaku untuk kelas kuliah yang dibuat sesudahnya.</p>}
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={save.isPending || total !== 100}>
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
