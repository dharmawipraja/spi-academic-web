import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTable } from '@/components/data-table'
import { useRowSort } from '@/hooks/use-row-sort'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { LEVEL_LABELS, LEVEL_SEMESTERS, LEVELS } from '@/lib/labels'
import { useJurusan } from './use-jurusan'

type Jurusan = components['schemas']['Jurusan']
type OpenDialog = { kind: 'form'; jurusan?: Jurusan } | { kind: 'delete'; jurusan: Jurusan }

const schema = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z]{2,5}$/, 'Kode jurusan 2-5 huruf'), name: z.string().trim().min(1, 'Nama wajib diisi'), nameIndonesian: z.string().trim().max(120, 'Maksimal 120 karakter') })

const LABELS = { code: 'Kode', name: 'Nama', nameIndonesian: 'Nama Indonesia (Bidang Studi)' }

function JurusanFormDialog({ jurusan, onClose }: { jurusan?: Jurusan; onClose: () => void }) {
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: async (v: z.infer<typeof schema>) => {
      // Blank clears it (null)
      const body = { ...v, nameIndonesian: v.nameIndonesian || null }
      return jurusan
        ? unwrap(await api.PATCH('/api/jurusan/{id}', { params: { path: { id: jurusan.id } }, body }))
        : unwrap(await api.POST('/api/jurusan', { body }))
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['jurusan'] })
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { code: jurusan?.code ?? '', name: jurusan?.name ?? '', nameIndonesian: jurusan?.nameIndonesian ?? '' } })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{jurusan ? 'Ubah Jurusan' : 'Tambah Jurusan'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {(['code', 'name', 'nameIndonesian'] as const).map((name) => (
              <Controller
                key={name}
                name={name}
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={name}>{LABELS[name]}</FieldLabel>
                    <Input {...field} id={name} aria-invalid={fieldState.invalid} />
                    {name === 'nameIndonesian' && <FieldDescription>Tampil sebagai Bidang Studi di transkrip</FieldDescription>}
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            ))}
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

export function JurusanPage() {
  const qc = useQueryClient()
  const query = useJurusan()
  const { data } = query
  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  // The whole list comes at once, so it sorts here
  const sorted = useRowSort(data?.items ?? [], { code: (j) => j.code, name: (j) => j.name, nameIndonesian: (j) => j.nameIndonesian ?? '' })
  const remove = useMutation({
    mutationFn: async (id: string) => unwrap(await api.DELETE('/api/jurusan/{id}', { params: { path: { id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['jurusan'] }),
    onError: (e) => toast.error(e.message),
    onSettled: () => setDialog(null),
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Jurusan</h1>
        <Button onClick={() => setDialog({ kind: 'form' })}>Tambah Jurusan</Button>
      </div>
      <DataTable
        rows={sorted.rows}
        rowKey={(j) => j.id}
        sort={sorted.sort}
        dir={sorted.dir}
        onSort={sorted.sortBy}
        query={query}
        empty="Belum ada jurusan."
        columns={[
          { key: 'code', label: 'Kode', cell: (j) => j.code },
          { key: 'name', label: 'Nama', cell: (j) => j.name },
          { key: 'nameIndonesian', label: 'Nama Indonesia', cell: (j) => j.nameIndonesian ?? '-' },
          {
            label: 'Aksi',
            cell: (j) => (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'form', jurusan: j })}>
                  Ubah
                </Button>
                <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'delete', jurusan: j })}>
                  Hapus
                </Button>
              </div>
            ),
          },
        ]}
      />
      <Card>
        <CardHeader>
          <CardTitle>Program</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-1 text-sm">
            {LEVELS.map((l) => (
              <li key={l}>
                {LEVEL_LABELS[l]}: {LEVEL_SEMESTERS[l]} semester
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {dialog?.kind === 'form' && <JurusanFormDialog jurusan={dialog.jurusan} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Hapus jurusan?"
          description={`Jurusan ${dialog.jurusan.code} - ${dialog.jurusan.name} akan dihapus.`}
          confirmLabel="Hapus"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(dialog.jurusan.id)}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
