import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { NILAI_LULUS, nilaiText } from '@/lib/magang'
import { refreshStudentViews } from '@/lib/student-views'
import { SupervisorField } from './magang-dialog'

type Student = components['schemas']['StudentSummary']

// Empty is no nilai; a comma is read as the decimal point, as staff type it ("54,5")
const score = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : Number(v.replace(',', '.'))))
  .refine((v) => v === null || Number.isFinite(v), 'Isi dengan angka')
  .refine((v) => v === null || (v >= 0 && v <= 100), 'Nilai 0 sampai 100')
  .refine((v) => v === null || Math.abs(v * 100 - Math.round(v * 100)) < 1e-9, 'Paling banyak dua angka di belakang koma')
const schema = z.object({ magangScore: score, examinerId: z.string().nullable(), tugasAkhirScore: score }).refine((v) => v.tugasAkhirScore === null || v.examinerId, {
  path: ['examinerId'],
  message: 'Pilih dosen penguji untuk nilai tugas akhir',
})
type Values = z.input<typeof schema>

const asText = (v: number | null) => (v === null ? '' : nilaiText(v))

/**
 * Isi nilai for one student back from magang: nilai magang, the dosen penguji who examined the laporan akhir, and nilai
 * tugas akhir, each out of 100 (Google Classroom's grade dialog shows a score the same way). Only what changed is sent;
 * the nilai tugas akhir waits for the laporan. Luluskan needs both at NILAI_LULUS or more.
 */
export function NilaiDialog({ student: s, onClose }: { student: Student; onClose: () => void }) {
  const qc = useQueryClient()
  const m = s.magang
  const hasLaporan = !!m.laporan
  const form = useForm<Values, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { magangScore: asText(m.magangScore), examinerId: m.examiner?.id ?? null, tugasAkhirScore: asText(m.tugasAkhirScore) },
  })
  const save = useMutation({
    mutationFn: async (v: z.output<typeof schema>) => {
      const changed = {
        ...(v.magangScore !== m.magangScore && { magangScore: v.magangScore }),
        ...(v.examinerId !== (m.examiner?.id ?? null) && { examinerId: v.examinerId }),
        ...(v.tugasAkhirScore !== m.tugasAkhirScore && { tugasAkhirScore: v.tugasAkhirScore }),
      }
      return unwrap(await api.PATCH('/api/magang/nilai', { body: { studentProfileId: s.id, ...changed } }))
    },
    onSuccess: () => {
      refreshStudentViews(qc)
      toast.success(`Nilai ${s.name} disimpan`)
      onClose()
    },
    onError: (e) => form.setError('root', { message: e.message }),
  })

  const scoreField = (name: 'magangScore' | 'tugasAkhirScore', label: string, disabled = false, note?: string) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <div className="flex items-center gap-2">
            <Input {...field} id={name} inputMode="decimal" className="w-24" disabled={disabled} aria-invalid={fieldState.invalid} />
            <span className="text-sm text-muted-foreground">/ 100</span>
          </div>
          {fieldState.error ? <FieldError errors={[fieldState.error]} /> : note && <FieldDescription>{note}</FieldDescription>}
        </Field>
      )}
    />
  )

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Isi nilai</DialogTitle>
          <DialogDescription>
            Nilai magang dan nilai tugas akhir {s.name}. Lulus bila keduanya {NILAI_LULUS} atau lebih; kosongkan nilai yang belum ada.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {scoreField('magangScore', 'Nilai magang')}
            <Controller
              name="examinerId"
              control={form.control}
              render={({ field, fieldState }) => (
                <div>
                  <SupervisorField label="Dosen penguji" placeholder="Pilih dosen penguji" value={field.value} current={m.examiner} onChange={field.onChange} />
                  <FieldError errors={[fieldState.error]} />
                </div>
              )}
            />
            {scoreField('tugasAkhirScore', 'Nilai tugas akhir', !hasLaporan, hasLaporan ? 'Nilai dari dosen penguji untuk laporan akhirnya.' : 'Diisi setelah laporan akhirnya diterima.')}
          </FieldGroup>
          {form.formState.errors.root && (
            <p role="alert" className="mt-3 text-sm wrap-break-word text-destructive">
              {form.formState.errors.root.message}
            </p>
          )}
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? 'Menyimpan…' : 'Simpan nilai'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
