import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTable } from '@/components/data-table'
import { useRowSort } from '@/hooks/use-row-sort'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { useRooms } from './use-rooms'

type Room = components['schemas']['Room']
type Dialog = { kind: 'form'; room?: Room } | { kind: 'delete'; room: Room }

const schema = z.object({ name: z.string().trim().min(1, 'Nama ruang wajib diisi').max(50, 'Paling panjang 50 karakter') })

function RoomFormDialog({ room, onClose }: { room?: Room; onClose: () => void }) {
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: async (body: z.infer<typeof schema>) =>
      room ? unwrap(await api.PATCH('/api/rooms/{id}', { params: { path: { id: room.id } }, body })) : unwrap(await api.POST('/api/rooms', { body })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['rooms'] })
      // A rename shows in every jadwal that uses the room
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { name: room?.name ?? '' } })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{room ? 'Ubah Ruang' : 'Tambah Ruang'}</DialogTitle>
          {room && <DialogDescription>Nama baru langsung tampil di semua jadwal yang memakai ruang ini.</DialogDescription>}
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <Controller
            name="name"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="room-name">Nama ruang</FieldLabel>
                <Input {...field} id="room-name" placeholder="mis. Main Kitchen, Ruang 101" aria-invalid={fieldState.invalid} />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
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

// The fixed room list a jadwal picks from, so a room used twice at once can be seen (the owner, 2026-11-20)
export function RoomsPage() {
  const qc = useQueryClient()
  const query = useRooms()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  // The whole list comes at once, so it sorts here
  const sorted = useRowSort(query.data?.items ?? [], { name: (r) => r.name })
  const remove = useMutation({
    mutationFn: async (id: string) => unwrap(await api.DELETE('/api/rooms/{id}', { params: { path: { id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['rooms'] }),
    onError: (e) => toast.error(e.message),
    onSettled: () => setDialog(null),
  })
  // Nonaktifkan: the room leaves the pickers; jadwal and pertemuan that have it keep it. Aktifkan brings it back.
  const toggle = useMutation({
    mutationFn: async (r: Room) => unwrap(await api.PATCH('/api/rooms/{id}', { params: { path: { id: r.id } }, body: { isActive: !r.isActive } })),
    onSuccess: (r) => {
      toast.success(r.isActive ? `${r.name} diaktifkan lagi` : `${r.name} dinonaktifkan`)
      return qc.invalidateQueries({ queryKey: ['rooms'] })
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Ruang</h1>
          <p className="text-sm text-muted-foreground">Ruang kelas, dapur, lab, dan ruang praktik yang dipilih di jadwal kelas kuliah. Ruang yang dinonaktifkan tidak bisa dipilih lagi; jadwal dan pertemuan yang sudah memakainya tetap.</p>
        </div>
        <Button onClick={() => setDialog({ kind: 'form' })}>Tambah Ruang</Button>
      </div>
      <DataTable
        rows={sorted.rows}
        rowKey={(r) => r.id}
        sort={sorted.sort}
        dir={sorted.dir}
        onSort={sorted.sortBy}
        query={query}
        empty="Belum ada ruang. Tambahkan ruangnya dulu, lalu pilih di jadwal kelas kuliah."
        columns={[
          { key: 'name', label: 'Nama', cell: (r) => r.name },
          { label: 'Status', cell: (r) => (r.isActive ? <Badge variant="outline">Aktif</Badge> : <Badge variant="secondary">Nonaktif</Badge>) },
          {
            label: 'Aksi',
            cell: (r) => (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" aria-label={`Ubah ${r.name}`} onClick={() => setDialog({ kind: 'form', room: r })}>
                  Ubah
                </Button>
                <Button variant="outline" size="sm" disabled={toggle.isPending} aria-label={`${r.isActive ? 'Nonaktifkan' : 'Aktifkan'} ${r.name}`} onClick={() => toggle.mutate(r)}>
                  {r.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                </Button>
                <Button variant="outline" size="sm" aria-label={`Hapus ${r.name}`} onClick={() => setDialog({ kind: 'delete', room: r })}>
                  Hapus
                </Button>
              </div>
            ),
          },
        ]}
      />
      {dialog?.kind === 'form' && <RoomFormDialog room={dialog.room} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={`Hapus ${dialog.room.name}?`}
          description="Ruang yang masih dipakai jadwal kelas kuliah tidak bisa dihapus."
          confirmLabel="Hapus"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(dialog.room.id)}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
