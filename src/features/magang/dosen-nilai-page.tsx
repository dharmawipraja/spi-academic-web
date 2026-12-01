import { zodResolver } from '@hookform/resolvers/zod'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileTextIcon, MapPinIcon } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatTanggal } from '@/lib/format'
import { LEVEL_LABELS } from '@/lib/labels'
import { PASS_RULE_TEXT, nilaiPassed, nilaiText } from '@/lib/magang'

type Row = components['schemas']['NilaiStudent']
const PAGE_SIZE = 50

// Still missing a nilai that is this dosen's to give
const todo = (r: Row) => (r.pembimbing && r.magangScore === null) || (r.penguji && r.ujianLaporanScore === null) || (r.pengujiTugasAkhir && r.tugasAkhirScore === null)

/**
 * A dosen's own Nilai page (the owner, 2026-11-28): the students they supervised, once back from magang (nilai magang),
 * those whose laporan akhir they examine (nilai ujian laporan magang) and D3s whose tugas akhir they examine (nilai tugas
 * akhir, SPI 2026-12-01), one card each, at 360px too. Those still to grade come
 * first, as Google Classroom's "To review" lists work waiting for a grade. A dosen's nilai counts at once.
 */
export function DosenNilaiPage() {
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<Row | null>(null)
  const { data, isLoading, isError } = useQuery({
    queryKey: ['nilai-students', page],
    queryFn: async () => unwrap(await api.GET('/api/me/nilai-students', { params: { query: { page, pageSize: PAGE_SIZE } } })),
    placeholderData: keepPreviousData,
  })
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (isError || !data) return <p className="text-sm text-destructive">Gagal memuat mahasiswa yang Anda nilai.</p>
  const waiting = data.items.filter(todo)
  const done = data.items.filter((r) => !todo(r))
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Nilai</h1>
        <p className="text-sm text-muted-foreground">
          Nilai magang untuk mahasiswa bimbingan Anda yang sudah kembali, nilai ujian laporan magang untuk laporan yang Anda uji, dan nilai tugas akhir untuk tugas akhir D3 yang Anda uji. Lulus bila nilainya {PASS_RULE_TEXT}.
        </p>
      </div>
      {data.total === 0 && <p className="text-muted-foreground">Belum ada mahasiswa yang perlu Anda nilai.</p>}
      {waiting.length > 0 && <Group title="Perlu dinilai" rows={waiting} onOpen={setOpen} />}
      {done.length > 0 && <Group title="Sudah dinilai" rows={done} onOpen={setOpen} />}
      {data.total > PAGE_SIZE && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} unit="mahasiswa" />}
      {open && <DosenNilaiDialog student={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Group({ title, rows, onOpen }: { title: string; rows: Row[]; onOpen: (r: Row) => void }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium">
        {title} ({rows.length})
      </h2>
      {rows.map((r) => (
        <div key={r.id} className="flex flex-col gap-1 rounded-md border p-3">
          <span className="font-medium wrap-break-word">{r.name}</span>
          <span className="text-sm text-muted-foreground">
            <span className="font-mono">{r.nim}</span> · <span title={r.jurusan.name}>{r.jurusan.code}</span> {LEVEL_LABELS[r.level as keyof typeof LEVEL_LABELS] ?? r.level}
          </span>
          <span className="flex items-center gap-1.5 text-sm">
            <MapPinIcon role="img" aria-label="Tempat magang" className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="wrap-break-word">
              {r.ojtPartner}
              {r.returnedOn && ` · kembali ${formatTanggal(r.returnedOn)}`}
            </span>
          </span>
          {r.laporan && (
            <a href={r.laporan.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm underline">
              <FileTextIcon aria-hidden className="size-3.5 shrink-0" />
              <span className="break-all">Laporan akhir · diterima {formatTanggal(r.laporan.receivedOn)}</span>
            </a>
          )}
          {r.tugasAkhir && (
            <a href={r.tugasAkhir.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm underline">
              <FileTextIcon aria-hidden className="size-3.5 shrink-0" />
              <span className="break-all">Tugas akhir · diterima {formatTanggal(r.tugasAkhir.receivedOn)}</span>
            </a>
          )}
          {/* Stacked on a phone, so the long labels never squeeze the nilai */}
          <dl className="mt-1 grid gap-x-3 text-sm sm:grid-cols-[auto_1fr]">
            {r.pembimbing && <Score label="Nilai magang (Anda pembimbing)" value={r.magangScore} />}
            {r.penguji && <Score label="Nilai ujian laporan magang (Anda penguji)" value={r.ujianLaporanScore} />}
            {r.pengujiTugasAkhir && <Score label="Nilai tugas akhir (Anda penguji)" value={r.tugasAkhirScore} />}
          </dl>
          <Button variant={todo(r) ? 'default' : 'outline'} size="sm" className="mt-1 min-h-11 self-start md:min-h-8" onClick={() => onOpen(r)}>
            {todo(r) ? 'Isi nilai' : 'Ubah nilai'}
          </Button>
        </div>
      ))}
    </section>
  )
}

function Score({ label, value }: { label: string; value: number | null }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={value !== null && !nilaiPassed(value) ? 'text-destructive' : undefined}>{value === null ? 'belum diisi' : nilaiText(value)}</dd>
    </>
  )
}

// Empty is no nilai; a comma is read as the decimal point ("54,5"), as in the staff dialog
const score = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : Number(v.replace(',', '.'))))
  .refine((v) => v === null || Number.isFinite(v), 'Isi dengan angka')
  .refine((v) => v === null || (v >= 0 && v <= 100), 'Nilai 0 sampai 100')
  .refine((v) => v === null || Math.abs(v * 100 - Math.round(v * 100)) < 1e-9, 'Paling banyak dua angka di belakang koma')
const schema = z.object({ magangScore: score, ujianLaporanScore: score, tugasAkhirScore: score })
const asText = (v: number | null) => (v === null ? '' : nilaiText(v))

/** The dosen's own nilai for one student: only the field(s) that are theirs, sent only when changed. */
function DosenNilaiDialog({ student: s, onClose }: { student: Row; onClose: () => void }) {
  const qc = useQueryClient()
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { magangScore: asText(s.magangScore), ujianLaporanScore: asText(s.ujianLaporanScore), tugasAkhirScore: asText(s.tugasAkhirScore) },
  })
  const save = useMutation({
    mutationFn: async (v: z.output<typeof schema>) =>
      unwrap(
        await api.PATCH('/api/me/nilai', {
          body: {
            studentProfileId: s.id,
            ...(s.pembimbing && v.magangScore !== s.magangScore && { magangScore: v.magangScore }),
            ...(s.penguji && v.ujianLaporanScore !== s.ujianLaporanScore && { ujianLaporanScore: v.ujianLaporanScore }),
            ...(s.pengujiTugasAkhir && v.tugasAkhirScore !== s.tugasAkhirScore && { tugasAkhirScore: v.tugasAkhirScore }),
          },
        }),
      ),
    // The answer is the magang's nilai only; the refetch also brings the tugas akhir's
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['nilai-students'] })
      toast.success(`Nilai ${s.name} disimpan`)
      onClose()
    },
    onError: (e) => form.setError('root', { message: e.message }),
  })
  const field = (name: 'magangScore' | 'ujianLaporanScore' | 'tugasAkhirScore', label: string) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field: f, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <div className="flex items-center gap-2">
            <Input {...f} id={name} inputMode="decimal" className="w-24" aria-invalid={fieldState.invalid} />
            <span className="text-sm text-muted-foreground">/ 100</span>
          </div>
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nilai {s.name}</DialogTitle>
          <DialogDescription>Lulus bila nilainya {PASS_RULE_TEXT}. Nilai Anda langsung dipakai; Staf Akademik masih bisa memperbaikinya.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {s.pembimbing && field('magangScore', 'Nilai magang')}
            {s.penguji && field('ujianLaporanScore', 'Nilai ujian laporan magang')}
            {s.pengujiTugasAkhir && field('tugasAkhirScore', 'Nilai tugas akhir')}
          </FieldGroup>
          {form.formState.errors.root && (
            <p role="alert" className="mt-3 text-sm wrap-break-word text-destructive">
              {form.formState.errors.root.message}
            </p>
          )}
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" className="min-h-11 md:min-h-8" disabled={save.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" className="min-h-11 md:min-h-8" disabled={save.isPending}>
              {save.isPending ? 'Menyimpan…' : 'Simpan nilai'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
