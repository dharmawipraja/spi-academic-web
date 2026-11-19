import { zodResolver } from '@hookform/resolvers/zod'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { StateRow } from '@/components/data-table'
import { Empty } from '@/components/detail-sections'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { FileInput } from '@/components/file-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatTanggal, formatTanggalWita } from '@/lib/format'
import { PARTNER_TYPE_LABELS } from '@/lib/labels'
import { useListSearch } from '@/lib/list-search'
import { type PartnerFormInput, type PartnerFormValues, partnerFormSchema } from '@/lib/partner-form'

type Partner = components['schemas']['Partner']
type Open = { kind: 'form'; partner?: Partner } | { kind: 'mou'; partner: Partner }
const route = getRouteApi('/_auth/manajemen/mitra')

function PartnerFormDialog({ partner, onClose }: { partner?: Partner; onClose: () => void }) {
  const qc = useQueryClient()
  const form = useForm<PartnerFormInput, unknown, PartnerFormValues>({
    resolver: zodResolver(partnerFormSchema),
    defaultValues: { name: partner?.name ?? '', type: partner?.type ?? '', startDate: partner?.startDate ?? '', endDate: partner?.endDate ?? '' },
  })
  const save = useMutation({
    mutationFn: async (body: PartnerFormValues) =>
      partner ? unwrap(await api.PATCH('/api/partners/{id}', { params: { path: { id: partner.id } }, body })) : unwrap(await api.POST('/api/partners', { body })),
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['partners'] })
      toast.success(partner ? `Data ${saved.name} disimpan` : `${saved.name} ditambahkan`)
      onClose()
    },
    // A duplicate name says which Mitra already has it, next to the name field
    onError: (e) => (e instanceof ApiError && e.code === 'PARTNER_NAME_TAKEN' ? form.setError('name', { message: e.message }) : toast.error(e.message)),
  })
  const input = (name: 'name' | 'startDate' | 'endDate', label: string, type = 'text') => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input {...field} id={name} type={type} aria-invalid={fieldState.invalid} />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{partner ? 'Ubah Mitra' : 'Tambah Mitra'}</DialogTitle>
          <DialogDescription>Tanggal mulai dan berakhir mengikuti masa berlaku MoU.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {input('name', 'Nama mitra')}
            <Controller
              name="type"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="type">Jenis</FieldLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="type" aria-invalid={fieldState.invalid}>
                      <SelectValue placeholder="Pilih jenis" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(PARTNER_TYPE_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <div className="grid grid-cols-2 gap-4">
              {input('startDate', 'Tanggal mulai', 'date')}
              {input('endDate', 'Tanggal berakhir', 'date')}
            </div>
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {partner ? 'Ubah Mitra' : 'Tambah Mitra'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function UploadMouDialog({ partner, onClose }: { partner: Partner; onClose: () => void }) {
  const qc = useQueryClient()
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string>()
  const upload = useMutation({
    mutationFn: async (f: File) =>
      unwrap(
        await api.POST('/api/partners/{id}/mou', {
          params: { path: { id: partner.id } },
          body: { file: f as unknown as string },
          bodySerializer: () => {
            const fd = new FormData()
            fd.append('file', f)
            return fd
          },
        }),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['partners'] })
      toast.success(`Dokumen MoU ${partner.name} diunggah`)
      onClose()
    },
    onError: (e) => setError(e.message),
  })
  return (
    // Closing would not stop an upload under way, and uploading again would put a second file in Drive
    <Dialog open onOpenChange={(open) => !open && !upload.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Unggah dokumen MoU</DialogTitle>
          <DialogDescription>
            {partner.name}, MoU {formatTanggal(partner.startDate)} sampai {formatTanggal(partner.endDate)}. PDF maksimal 10 MB, disimpan di Google Drive.
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="mou">File MoU (PDF)</FieldLabel>
          <FileInput
            id="mou"
            accept=".pdf,application/pdf"
            file={file}
            onChange={(f) => {
              setFile(f)
              setError(undefined)
            }}
          />
          {partner.mou && <FieldDescription className="text-amber-700 dark:text-amber-400">Sudah ada dokumen MoU. File baru menggantikannya, dan yang lama dipindah ke sampah Google Drive.</FieldDescription>}
          <FieldError>{error}</FieldError>
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={upload.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="button" disabled={!file || upload.isPending} onClick={() => file && upload.mutate(file)}>
            {upload.isPending ? 'Mengunggah…' : 'Unggah'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function PartnersPage() {
  // Search and page live in the URL, so a refresh or Back keeps them; this list has no sort
  const navigate = route.useNavigate()
  const params = route.useSearch()
  const list = useListSearch(params, (fn) => navigate({ search: fn, replace: true }), '')
  const page = list.page
  const search = params.q ?? ''
  const query = useQuery({
    queryKey: ['partners', page, search],
    queryFn: async () => unwrap(await api.GET('/api/partners', { params: { query: { page, ...(search && { search }) } } })),
    // The old page stays on screen while the next one loads, instead of a flash of "Memuat..."
    placeholderData: keepPreviousData,
  })
  const { data } = query
  const [open, setOpen] = useState<Open | null>(null)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Mitra</h1>
        <Button onClick={() => setOpen({ kind: 'form' })}>Tambah Mitra</Button>
      </div>
      <Input
        className="max-w-xs"
        aria-label="Cari nama Mitra"
        placeholder="Cari nama Mitra"
        value={list.text}
        onChange={(e) => list.setText(e.target.value)}
      />
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama mitra</TableHead>
              <TableHead>Jenis</TableHead>
              <TableHead>Tanggal mulai</TableHead>
              <TableHead>Tanggal berakhir</TableHead>
              <TableHead>Sedang magang di sini</TableHead>
              <TableHead>Dokumen MoU</TableHead>
              <TableHead>Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.items.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="whitespace-normal break-words">{p.name}</TableCell>
                <TableCell>{PARTNER_TYPE_LABELS[p.type]}</TableCell>
                <TableCell>{formatTanggal(p.startDate)}</TableCell>
                <TableCell>{formatTanggal(p.endDate)}</TableCell>
                <TableCell className="tabular-nums">{p.activeMagang > 0 ? `${p.activeMagang} mahasiswa` : <Empty />}</TableCell>
                <TableCell>
                  {p.mou ? (
                    <>
                      <a href={p.mou.url} target="_blank" rel="noreferrer" className="underline">
                        Buka di Drive
                      </a>
                      <div className="text-xs text-muted-foreground">Diunggah {formatTanggalWita(p.mou.uploadedAt)}</div>
                    </>
                  ) : (
                    <Empty />
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setOpen({ kind: 'form', partner: p })}>
                      Ubah
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setOpen({ kind: 'mou', partner: p })}>
                      {p.mou ? 'Ganti MoU' : 'Unggah MoU'}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            <StateRow colSpan={7} query={query} empty={search ? `Tidak ada Mitra bernama "${search}".` : 'Belum ada mitra.'} />
          </TableBody>
        </Table>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}

      {open?.kind === 'form' && <PartnerFormDialog partner={open.partner} onClose={() => setOpen(null)} />}
      {open?.kind === 'mou' && <UploadMouDialog partner={open.partner} onClose={() => setOpen(null)} />}
    </div>
  )
}
