import { zodResolver } from '@hookform/resolvers/zod'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTable } from '@/components/data-table'
import { Pager } from '@/components/pager'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CloseTermDialog } from '@/features/terms/close-term-dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { currentYearWita, formatTanggal, todayWita } from '@/lib/format'
import { TERM_KIND_LABELS } from '@/lib/labels'
import { useListSearch } from '@/lib/list-search'
import { nextTermCard, setupSteps } from '@/lib/semester-setup'
import { useSetupData } from '@/features/semester-setup/use-setup-data'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { MoreHorizontal } from 'lucide-react'

type Term = components['schemas']['Term']
type Dialog = { kind: 'create'; next?: { academicYear: number; kind: 'ganjil' | 'genap' } } | { kind: 'deactivate' | 'delete' | 'close'; term: Term }

const PAGE_SIZE = 20
const schema = z.object({
  academicYear: z.number({ error: 'Tahun akademik wajib diisi' }).int().min(2000, 'Tahun tidak valid').max(2100, 'Tahun tidak valid'),
  kind: z.enum(['ganjil', 'genap']),
  startsOn: z.string().min(1, 'Tanggal mulai wajib diisi'),
  endsOn: z.string().min(1, 'Tanggal selesai wajib diisi'),
}).refine((v) => !v.startsOn || !v.endsOn || v.endsOn > v.startsOn, { message: 'Tanggal selesai harus setelah tanggal mulai', path: ['endsOn'] })

// SPI's usual days, which the form fills in: Ganjil August to January, Genap February to July (as the API's usualTermDates)
const usualDates = (year: number, kind: 'ganjil' | 'genap') => kind === 'ganjil'
  ? { startsOn: `${year}-08-01`, endsOn: `${year + 1}-01-31` }
  : { startsOn: `${year + 1}-02-01`, endsOn: `${year + 1}-07-31` }

// The term after the latest one: ganjil -> genap of the same year, genap -> ganjil of the next
// shortcut: the list is newest first and read up to 100 terms, fine for decades of semesters
const nextTerm = (terms?: Term[]): { academicYear: number; kind: 'ganjil' | 'genap' } | undefined => {
  const last = terms?.[0]
  if (!last) return { academicYear: currentYearWita(), kind: 'ganjil' }
  return last.kind === 'ganjil' ? { academicYear: last.academicYear, kind: 'genap' } : { academicYear: last.academicYear + 1, kind: 'ganjil' }
}

function TermFormDialog({ onClose, initial, onSaved }: { onClose: () => void; initial?: { academicYear: number; kind: 'ganjil' | 'genap' }; onSaved?: (t: Term) => void }) {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: async (body: z.infer<typeof schema>) => unwrap(await api.POST('/api/terms', { body })),
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: ['terms'] })
      onClose()
      onSaved?.(t)
    },
    onError: (e) => toast.error(e.message),
  })
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { academicYear: initial?.academicYear ?? currentYearWita(), kind: initial?.kind ?? ('ganjil' as const), ...usualDates(initial?.academicYear ?? currentYearWita(), initial?.kind ?? 'ganjil') },
  })
  const year = useWatch({ control: form.control, name: 'academicYear' })
  // A new year or Jenis fills in that semester's usual days again; staff change them after if SPI's calendar differs
  const refill = (y: number, k: 'ganjil' | 'genap') => {
    if (!Number.isInteger(y)) return
    const d = usualDates(y, k)
    form.setValue('startsOn', d.startsOn)
    form.setValue('endsOn', d.endsOn)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Siapkan semester baru</DialogTitle>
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
                    onChange={(e) => {
                      const y = e.target.value === '' ? NaN : Number(e.target.value)
                      field.onChange(y)
                      refill(y, form.getValues('kind'))
                    }}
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
                  <FieldLabel htmlFor="kind">Jenis</FieldLabel>
                  <Select value={field.value} onValueChange={(v) => { field.onChange(v); refill(form.getValues('academicYear'), v as 'ganjil' | 'genap') }}>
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
            <div className="grid gap-4 sm:grid-cols-2">
              {(['startsOn', 'endsOn'] as const).map((name) => (
                <Controller
                  key={name}
                  name={name}
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor={name}>{name === 'startsOn' ? 'Tanggal mulai' : 'Tanggal selesai'}</FieldLabel>
                      <Input id={name} type="date" min="2000-01-01" {...field} aria-invalid={fieldState.invalid} />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
              ))}
            </div>
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={create.isPending}>
              Simpan dan siapkan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const route = getRouteApi('/_auth/manajemen/semester/')

export function TermsPage() {
  const qc = useQueryClient()
  // Sort and page live in the URL, so a refresh or Back keeps them; with no sort the newest semester comes first
  const navigate = route.useNavigate()
  const search = route.useSearch()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), '')
  const page = list.page
  const sorting = { sort: search.sort, dir: search.dir }
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const query = useQuery({
    queryKey: ['terms', page, sorting],
    queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { page, pageSize: PAGE_SIZE, ...sorting } } })),
    placeholderData: keepPreviousData,
  })
  const { data } = query
  // The latest term across all pages (same query as the Siapkan page), not just the page on screen
  const all = useQuery({
    queryKey: ['terms', 'all'],
    queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { pageSize: 100 } } })),
  })
  // Beranda's "Siapkan" lands here with ?baru to open the new-term dialog, once
  const baru = route.useSearch().baru
  // The dialog opens while rendering; the effect then drops ?baru from the URL so it doesn't open again
  if (baru && all.data && !dialog) setDialog({ kind: 'create', next: nextTerm(all.data.items) })
  useEffect(() => {
    if (baru && all.data) navigate({ search: (s) => ({ ...s, baru: undefined }), replace: true })
  }, [baru, all.data, navigate])
  // A term already made and not started yet is where setup continues; only without one does the button make the next term
  const card = all.data ? nextTermCard(all.data.items, todayWita()) : null
  // How far the semester being prepared is, for its Status badge
  const preparing = card?.kind === 'siapkan' ? card.term : undefined
  const setup = useSetupData(preparing?.id, !!preparing)
  const progress = preparing && setup.plan && setup.offerings
    ? setupSteps({ term: preparing, plan: setup.plan, offerings: setup.offerings, anyActiveTerm: setup.anyActiveTerm }).filter((x) => x.done).length
    : undefined
  const act = useMutation({
    mutationFn: async ({ kind, term }: { kind: 'deactivate' | 'delete'; term: Term }) => {
      const params = { params: { path: { id: term.id } } }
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
        {/* One way in: continue the semester being prepared, or prepare the next one (its year and Jenis can be changed in the dialog) */}
        {card?.kind === 'siapkan' ? (
          <Button asChild>
            <Link to="/manajemen/semester/$id" params={{ id: card.term.id }}>Lanjutkan siapkan {card.term.name}</Link>
          </Button>
        ) : (
          <Button disabled={!all.data} onClick={() => setDialog({ kind: 'create', next: nextTerm(all.data?.items) })}>
            Siapkan {(() => { const n = nextTerm(all.data?.items); return n ? `${TERM_KIND_LABELS[n.kind]} ${n.academicYear}/${n.academicYear + 1}` : 'semester berikutnya' })()}
          </Button>
        )}
      </div>
      <DataTable
        rows={data?.items ?? []}
        rowKey={(t) => t.id}
        sort={search.sort}
        dir={list.dir}
        onSort={list.sortBy}
        query={query}
        empty="Belum ada semester."
        columns={[
          {
            key: 'name',
            label: 'Nama',
            cell: (t) => (
              <Link to="/manajemen/semester/$id" params={{ id: t.id }} className="font-medium underline-offset-4 hover:underline">
                {t.name}
              </Link>
            ),
          },
          { key: 'startsOn', label: 'Tanggal', cell: (t) => (t.startsOn && t.endsOn ? `${formatTanggal(t.startsOn)} – ${formatTanggal(t.endsOn)}` : '-') },
          {
            label: 'Status',
            cell: (t) => t.isActive
              ? <div className="flex gap-1"><Badge>Berjalan</Badge>{t.closed && <Badge variant="secondary">Ditutup</Badge>}</div>
              : t.closed
                ? <Badge variant="secondary">Selesai</Badge>
                : <Badge variant="outline">{t.id === preparing?.id && progress !== undefined ? `Disiapkan · ${progress} dari 4` : 'Belum dimulai'}</Badge>,
          },
          {
            label: 'Aksi',
            // Mulai semester is on its Siapkan page only, after its steps; Nonaktifkan and Hapus are rare, so they sit in ⋯
            cell: (t) => (
              <div className="flex items-center gap-2">
                {t.isActive && !t.closed && <Button size="sm" onClick={() => setDialog({ kind: 'close', term: t })}>Tutup semester</Button>}
                <Button asChild variant="outline" size="sm">
                  <Link to="/manajemen/semester/$id" params={{ id: t.id }}>{!t.isActive && !t.closed ? 'Lanjutkan' : 'Lihat'}</Link>
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" aria-label={`Aksi lain ${t.name}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {t.isActive ? (
                      <DropdownMenuItem variant="destructive" onSelect={() => setDialog({ kind: 'deactivate', term: t })}>Nonaktifkan</DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem variant="destructive" onSelect={() => setDialog({ kind: 'delete', term: t })}>Hapus semester</DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ),
          },
        ]}
      />
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}

      {dialog?.kind === 'create' && (
        <TermFormDialog
          initial={dialog.next}
          onClose={() => setDialog(null)}
          onSaved={(t) => navigate({ to: '/manajemen/semester/$id', params: { id: t.id } })}
        />
      )}
      {dialog?.kind === 'deactivate' && (
        <ConfirmDialog
          title={`Nonaktifkan ${dialog.term.name}?`}
          description="Tidak akan ada semester aktif sampai Anda memulai satu semester. Selama itu KRS mahasiswa dan jadwal mengajar dosen kosong, kelas kuliah tidak bisa dibuat, dan mahasiswa yang sudah punya kelas kuliah semester ini tidak bisa pindah kelas."
          confirmLabel="Nonaktifkan"
          pending={act.isPending}
          onConfirm={() => act.mutate({ kind: 'deactivate', term: dialog.term })}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'close' && <CloseTermDialog term={dialog.term} open onOpenChange={(o) => !o && setDialog(null)} />}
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
