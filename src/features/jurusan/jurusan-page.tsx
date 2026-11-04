import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { LEVEL_LABELS, LEVEL_SEMESTERS, LEVELS } from '@/lib/labels'
import { useJurusan } from '../master/lookups'

type Jurusan = components['schemas']['Jurusan']
type Dialog = { kind: 'form'; jurusan?: Jurusan } | { kind: 'delete'; jurusan: Jurusan }

const schema = z.object({ code: z.string().trim().min(1, 'Kode wajib diisi'), name: z.string().trim().min(1, 'Nama wajib diisi') })

function JurusanFormDialog({ jurusan, onClose }: { jurusan?: Jurusan; onClose: () => void }) {
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: async (body: z.infer<typeof schema>) =>
      jurusan
        ? unwrap(await api.PATCH('/api/jurusan/{id}', { params: { path: { id: jurusan.id } }, body }))
        : unwrap(await api.POST('/api/jurusan', { body })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['jurusan'] })
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { code: jurusan?.code ?? '', name: jurusan?.name ?? '' } })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{jurusan ? 'Ubah Jurusan' : 'Tambah Jurusan'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {(['code', 'name'] as const).map((name) => (
              <Controller
                key={name}
                name={name}
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor={name}>{name === 'code' ? 'Kode' : 'Nama'}</FieldLabel>
                    <Input {...field} id={name} aria-invalid={fieldState.invalid} />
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
  const { data, isLoading } = useJurusan()
  const [dialog, setDialog] = useState<Dialog | null>(null)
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
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kode</TableHead>
              <TableHead>Nama</TableHead>
              <TableHead>Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.items.map((j) => (
              <TableRow key={j.id}>
                <TableCell>{j.code}</TableCell>
                <TableCell>{j.name}</TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'form', jurusan: j })}>
                      Ubah
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'delete', jurusan: j })}>
                      Hapus
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {(isLoading || data?.items.length === 0) && (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground">
                  {isLoading ? 'Memuat...' : 'Belum ada jurusan.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Jenjang</CardTitle>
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
