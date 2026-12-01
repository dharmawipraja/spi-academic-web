import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { hasTugasAkhir } from '@/lib/labels'
import { PASS_RULE_TEXT, nilaiText } from '@/lib/magang'
import { refreshStudentViews } from '@/lib/student-views'
import { SupervisorField } from './magang-dialog'

type Student = components['schemas']['StudentSummary']
type TugasAkhir = components['schemas']['TugasAkhir']

// Empty is no nilai; a comma is read as the decimal point, as staff type it ("54,5")
const score = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : Number(v.replace(',', '.'))))
  .refine((v) => v === null || Number.isFinite(v), 'Isi dengan angka')
  .refine((v) => v === null || (v >= 0 && v <= 100), 'Nilai 0 sampai 100')
  .refine((v) => v === null || Math.abs(v * 100 - Math.round(v * 100)) < 1e-9, 'Paling banyak dua angka di belakang koma')
const schema = z
  .object({ magangScore: score, examinerId: z.string().nullable(), ujianLaporanScore: score, taExaminerId: z.string().nullable(), taScore: score })
  .refine((v) => v.ujianLaporanScore === null || v.examinerId, { path: ['examinerId'], message: 'Pilih dosen penguji untuk nilai ujian laporan magang' })
  .refine((v) => v.taScore === null || v.taExaminerId, { path: ['taExaminerId'], message: 'Pilih dosen penguji untuk nilai tugas akhir' })
type Values = z.input<typeof schema>
type Out = z.output<typeof schema>

const asText = (v: number | null) => (v === null ? '' : nilaiText(v))

/**
 * Isi nilai for one student back from magang: nilai magang, the dosen penguji who examined the laporan akhir, and nilai
 * ujian laporan magang, each out of 100 (Google Classroom's grade dialog shows a score the same way). For D3, once the
 * laporan is in, also the tugas akhir's own penguji and nilai (SPI, 2026-12-01). The tugas akhir is read fresh when the
 * dialog opens (a list row has none, and a cached one may miss a nilai the penguji gave since), so an unchanged field
 * never clears it. Only what changed is sent.
 */
export function NilaiDialog({ student: s, onClose }: { student: Student; onClose: () => void }) {
  const d3 = hasTugasAkhir(s.level) && !!s.magang.laporan
  const detail = useQuery({
    queryKey: ['students', s.id, 'nilai-dialog'],
    enabled: d3,
    gcTime: 0,
    queryFn: async () => unwrap(await api.GET('/api/students/{id}', { params: { path: { id: s.id } } })),
  })
  const ta = d3 ? detail.data?.tugasAkhir : null
  if (d3 && !ta)
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Isi nilai</DialogTitle>
            <DialogDescription>{detail.isError ? 'Gagal memuat data tugas akhir.' : 'Memuat...'}</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    )
  return <NilaiForm student={s} ta={ta ?? null} onClose={onClose} />
}

function NilaiForm({ student: s, ta: opened, onClose }: { student: Student; ta: TugasAkhir | null; onClose: () => void }) {
  const qc = useQueryClient()
  // The defaults and the diff share the tugas akhir as it was when the dialog opened, whatever refetches meanwhile
  const [ta] = useState(opened)
  const m = s.magang
  const hasLaporan = !!m.laporan
  const form = useForm<Values, unknown, Out>({
    resolver: zodResolver(schema),
    defaultValues: {
      magangScore: asText(m.magangScore),
      examinerId: m.examiner?.id ?? null,
      ujianLaporanScore: asText(m.ujianLaporanScore),
      taExaminerId: ta?.examiner?.id ?? null,
      taScore: asText(ta?.score ?? null),
    },
  })
  const save = useMutation({
    // Two parts, two routes: the magang's nilai, then D3's tugas akhir; each only when something in it changed
    mutationFn: async (v: Out) => {
      const changed = {
        ...(v.magangScore !== m.magangScore && { magangScore: v.magangScore }),
        ...(v.examinerId !== (m.examiner?.id ?? null) && { examinerId: v.examinerId }),
        ...(v.ujianLaporanScore !== m.ujianLaporanScore && { ujianLaporanScore: v.ujianLaporanScore }),
      }
      if (Object.keys(changed).length) unwrap(await api.PATCH('/api/magang/nilai', { body: { studentProfileId: s.id, ...changed } }))
      if (!ta) return
      const taChanged = {
        ...(v.taExaminerId !== (ta.examiner?.id ?? null) && { examinerId: v.taExaminerId }),
        ...(v.taScore !== ta.score && { score: v.taScore }),
      }
      if (Object.keys(taChanged).length) unwrap(await api.PATCH('/api/magang/tugas-akhir/nilai', { body: { studentProfileId: s.id, ...taChanged } }))
    },
    onSuccess: () => {
      refreshStudentViews(qc)
      toast.success(`Nilai ${s.name} disimpan`)
      onClose()
    },
    // The magang part may already be saved when the tugas akhir part is refused: the views reload, the message says why
    onError: (e) => {
      refreshStudentViews(qc)
      form.setError('root', { message: e.message })
    },
  })

  const scoreField = (name: 'magangScore' | 'ujianLaporanScore' | 'taScore', label: string, disabled = false, note?: string) => (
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
  const penguji = (name: 'examinerId' | 'taExaminerId', label: string, current: { id: string; name: string } | null | undefined) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <div>
          <SupervisorField id={name} label={label} placeholder="Pilih dosen penguji" value={field.value} current={current} onChange={field.onChange} />
          <FieldError errors={[fieldState.error]} />
        </div>
      )}
    />
  )

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Isi nilai</DialogTitle>
          <DialogDescription>
            Nilai magang dan nilai ujian laporan magang {s.name}
            {ta && ', dan nilai tugas akhirnya'}. Lulus bila setiap nilainya {PASS_RULE_TEXT}; kosongkan nilai yang belum ada.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {scoreField('magangScore', 'Nilai magang')}
            {penguji('examinerId', 'Dosen penguji laporan magang', m.examiner)}
            {scoreField('ujianLaporanScore', 'Nilai ujian laporan magang', !hasLaporan, hasLaporan ? 'Nilai dari dosen penguji untuk laporan akhirnya.' : 'Diisi setelah laporan akhirnya diterima.')}
            {ta && (
              <FieldSet>
                <FieldLegend>Tugas akhir</FieldLegend>
                <FieldGroup>
                  {penguji('taExaminerId', 'Dosen penguji tugas akhir', ta.examiner)}
                  {scoreField('taScore', 'Nilai tugas akhir', !ta.document, ta.document ? 'Nilai dari dosen penguji untuk tugas akhirnya.' : 'Diisi setelah tugas akhirnya diunggah.')}
                </FieldGroup>
              </FieldSet>
            )}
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
