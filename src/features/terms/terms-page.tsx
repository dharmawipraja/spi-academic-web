import { zodResolver } from '@hookform/resolvers/zod'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Pager } from '@/components/pager'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { currentYearWita } from '@/lib/format'
import { TERM_KIND_LABELS } from '@/lib/labels'

type Term = components['schemas']['Term']
type Dialog = { kind: 'create' } | { kind: 'activate' | 'deactivate' | 'delete'; term: Term }

const PAGE_SIZE = 20
const schema = z.object({
  academicYear: z.number({ error: 'Tahun akademik wajib diisi' }).int().min(2000, 'Tahun tidak valid').max(2100, 'Tahun tidak valid'),
  kind: z.enum(['ganjil', 'genap']),
})

function TermFormDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: async (body: z.infer<typeof schema>) => unwrap(await api.POST('/api/terms', { body })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['terms'] })
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { academicYear: currentYearWita(), kind: 'ganjil' as const },
  })
  const year = useWatch({ control: form.control, name: 'academicYear' })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tambah Semester</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => create.mutate(v))} noValidate>
          <FieldGroup>
            <Controller
              name="academicYear"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="academicYear">Tahun Akademik</FieldLabel>
                  <Input
                    id="academicYear"
                    type="number"
                    value={Number.isNaN(field.value) ? '' : field.value}
                    onChange={(e) => field.onChange(e.target.value === '' ? NaN : Number(e.target.value))}
                    aria-invalid={fieldState.invalid}
                  />
                  {Number.isInteger(year) && <p className="text-sm text-muted-foreground">{`${year}/${year + 1}`}</p>}
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              name="kind"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="kind">Semester</FieldLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="kind">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(TERM_KIND_LABELS) as (keyof typeof TERM_KIND_LABELS)[]).map((k) => (
                        <SelectItem key={k} value={k}>
                          {TERM_KIND_LABELS[k]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={create.isPending}>
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function TermsPage() {
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const { data, isLoading } = useQuery({
    queryKey: ['terms', page],
    queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { page, pageSize: PAGE_SIZE } } })),
    placeholderData: keepPreviousData,
  })
  const act = useMutation({
    mutationFn: async ({ kind, term }: { kind: 'activate' | 'deactivate' | 'delete'; term: Term }) => {
      const params = { params: { path: { id: term.id } } }
      if (kind === 'activate') return unwrap(await api.POST('/api/terms/{id}/activate', params))
      if (kind === 'deactivate') return unwrap(await api.POST('/api/terms/{id}/deactivate', params))
      return unwrap(await api.DELETE('/api/terms/{id}', params))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['terms'] }),
    onError: (e) => toast.error(e.message),
    onSettled: () => setDialog(null),
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Semester</h1>
        <Button onClick={() => setDialog({ kind: 'create' })}>Tambah Semester</Button>
      </div>
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.items.map((t) => (
              <TableRow key={t.id}>
                <TableCell>{t.name}</TableCell>
                <TableCell>{t.isActive && <Badge>Aktif</Badge>}</TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    {t.isActive ? (
                      <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'deactivate', term: t })}>
                        Nonaktifkan
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'activate', term: t })}>
                        Aktifkan
                      </Button>
                    )}
                    {/* The active semester can't be deleted; Nonaktifkan first */}
                    {!t.isActive && (
                      <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'delete', term: t })}>
                        Hapus
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {(isLoading || data?.items.length === 0) && (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground">
                  {isLoading ? 'Memuat...' : 'Belum ada semester.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}

      {dialog?.kind === 'create' && <TermFormDialog onClose={() => setDialog(null)} />}
      {dialog?.kind === 'activate' && (
        <ConfirmDialog
          title={`Aktifkan ${dialog.term.name}?`}
          description="Semester aktif saat ini akan dinonaktifkan."
          confirmLabel="Aktifkan"
          pending={act.isPending}
          onConfirm={() => act.mutate({ kind: 'activate', term: dialog.term })}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'deactivate' && (
        <ConfirmDialog
          title={`Nonaktifkan ${dialog.term.name}?`}
          description="Tidak akan ada semester aktif sampai Anda mengaktifkan satu. Selama itu KRS mahasiswa dan jadwal mengajar dosen kosong, kelas kuliah tidak bisa dibuat, dan mahasiswa yang sudah punya kelas kuliah tidak bisa pindah kelas."
          confirmLabel="Nonaktifkan"
          pending={act.isPending}
          onConfirm={() => act.mutate({ kind: 'deactivate', term: dialog.term })}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Hapus semester?"
          description={`${dialog.term.name} akan dihapus.`}
          confirmLabel="Hapus"
          pending={act.isPending}
          onConfirm={() => act.mutate({ kind: 'delete', term: dialog.term })}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
