import { zodResolver } from '@hookform/resolvers/zod'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { DataTable } from '@/components/data-table'
import { Empty } from '@/components/detail-sections'
import { FileDownload } from '@/components/file-download'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { FileInput } from '@/components/file-input'
import { SelectField } from '@/components/select-field'
import { ApiError, api, unwrap, formData } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatTanggal, formatTanggalWita } from '@/lib/format'
import { PARTNER_TYPE_LABELS } from '@/lib/labels'
import { useListSearch } from '@/hooks/use-list-search'
import { type PartnerFormInput, type PartnerFormValues, partnerFormSchema } from '@/lib/partner-form'
import { useCanChange } from '@/hooks/use-can-change'

type Partner = components['schemas']['Partner']
type Open = { kind: 'form'; partner?: Partner } | { kind: 'mou'; partner: Partner }
const route = getRouteApi('/_auth/manajemen/mitra')

function PartnerFormDialog({ partner, onClose }: { partner?: Partner; onClose: () => void }) {
  const qc = useQueryClient()
  const form = useForm<PartnerFormInput, unknown, PartnerFormValues>({
    resolver: zodResolver(partnerFormSchema),
    defaultValues: { name: partner?.name ?? '', type: partner?.type ?? '', startDate: partner?.startDate ?? '', endDate: partner?.endDate ?? '', address: partner?.address ?? '', picName: partner?.picName ?? '' },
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
  // type 'multiline' is a textarea (Alamat); a hint goes under the box
  const input = (name: 'name' | 'startDate' | 'endDate' | 'address' | 'picName', label: string, type = 'text', hint?: string) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          {type === 'multiline' ? (
            <Textarea {...field} id={name} rows={3} aria-invalid={fieldState.invalid} />
          ) : (
            <Input {...field} id={name} type={type} aria-invalid={fieldState.invalid} />
          )}
          {hint && <FieldDescription>{hint}</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{partner ? 'Ubah Mitra' : 'Tambah Mitra'}</DialogTitle>
          <DialogDescription>Tanggal mulai dan berakhir mengikuti masa berlaku MoU.</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {input('name', 'Nama mitra')}
            <SelectField control={form.control} name="type" label="Jenis" placeholder="Pilih jenis" options={Object.entries(PARTNER_TYPE_LABELS).map(([value, label]) => ({ value, label }))} />
            {input('address', 'Alamat', 'multiline', 'Boleh kosong')}
            {input('picName', 'Nama PIC', 'text', 'Orang yang dihubungi di mitra ini. Boleh kosong')}
            <div className="grid grid-cols-2 gap-4">
              {input('startDate', 'Tanggal mulai', 'date')}
              {input('endDate', 'Tanggal berakhir', 'date')}
            </div>
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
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
          bodySerializer: formData,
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
  // Search, sort and page live in the URL, so a refresh or Back keeps them; with no sort the list goes by name
  const navigate = route.useNavigate()
  const params = route.useSearch()
  // Pimpinan reads the list: no Tambah, Ubah or MoU upload (the API refuses them too)
  const canChange = useCanChange()
  const list = useListSearch(params, (fn) => navigate({ search: fn, replace: true }), '')
  const page = list.page
  const search = params.q ?? ''
  const query = useQuery({
    queryKey: ['partners', page, search, params.sort, params.dir],
    queryFn: async () => unwrap(await api.GET('/api/partners', { params: { query: { page, ...(search && { search }), sort: params.sort, dir: params.dir } } })),
    // The old page stays on screen while the next one loads, instead of a flash of "Memuat..."
    placeholderData: keepPreviousData,
  })
  const { data } = query
  const [open, setOpen] = useState<Open | null>(null)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Mitra</h1>
        {canChange && <Button onClick={() => setOpen({ kind: 'form' })}>Tambah Mitra</Button>}
      </div>
      <Input
        className="max-w-xs"
        aria-label="Cari nama Mitra"
        placeholder="Cari nama Mitra"
        value={list.text}
        onChange={(e) => list.setText(e.target.value)}
      />
      <DataTable
        rows={data?.items ?? []}
        rowKey={(p) => p.id}
        sort={params.sort}
        dir={list.dir}
        onSort={list.sortBy}
        query={query}
        empty={search ? `Tidak ada Mitra bernama "${search}".` : 'Belum ada mitra.'}
        columns={[
          { key: 'name', label: 'Nama mitra', className: 'whitespace-normal wrap-break-word', cell: (p) => p.name },
          { key: 'type', label: 'Jenis', cell: (p) => PARTNER_TYPE_LABELS[p.type] },
          { label: 'Alamat', className: 'min-w-48 whitespace-pre-line wrap-break-word', cell: (p) => p.address ?? <Empty /> },
          { label: 'PIC', className: 'min-w-36 whitespace-normal wrap-break-word', cell: (p) => p.picName ?? <Empty /> },
          { key: 'startDate', label: 'Tanggal mulai', cell: (p) => formatTanggal(p.startDate) },
          { key: 'endDate', label: 'Tanggal berakhir', cell: (p) => formatTanggal(p.endDate) },
          { key: 'activeMagang', label: 'Sedang magang di sini', cell: (p) => (p.activeMagang > 0 ? <span className="tabular-nums">{p.activeMagang} mahasiswa</span> : <Empty />) },
          {
            label: 'Dokumen MoU',
            cell: (p) =>
              p.mou ? (
                <>
                  <FileDownload label="Unduh MoU" fallbackName="MoU.pdf" load={() => api.GET('/api/partners/{id}/mou', { params: { path: { id: p.id } }, parseAs: 'blob' })} />
                  <div className="text-xs text-muted-foreground">Diunggah {formatTanggalWita(p.mou.uploadedAt)}</div>
                </>
              ) : (
                <Empty />
              ),
          },
          ...(!canChange ? [] : [{
            label: 'Aksi',
            cell: (p: Partner) => (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setOpen({ kind: 'form', partner: p })}>
                  Ubah
                </Button>
                <Button variant="outline" size="sm" onClick={() => setOpen({ kind: 'mou', partner: p })}>
                  {p.mou ? 'Ganti MoU' : 'Unggah MoU'}
                </Button>
              </div>
            ),
          }]),
        ]}
      />
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}

      {open?.kind === 'form' && <PartnerFormDialog partner={open.partner} onClose={() => setOpen(null)} />}
      {open?.kind === 'mou' && <UploadMouDialog partner={open.partner} onClose={() => setOpen(null)} />}
    </div>
  )
}
