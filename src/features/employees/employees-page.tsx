import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { ArrowDownIcon, ArrowUpIcon, XIcon } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { Empty } from '@/components/detail-sections'
import { FilterButton } from '@/components/filter-button'
import { ImportDialog } from '@/components/import-dialog'
import { Pager } from '@/components/pager'
import { TemporaryPasswordDialog } from '@/components/temporary-password-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import type { paths } from '@/lib/api/schema'
import { downloadBlob } from '@/lib/download'
import { ROLE_LABELS, type Role } from '@/lib/roles'
import { useDebounced } from '@/lib/use-debounced'
import { type Employee, EmployeeFormDialog, RoleBadges, StatusBadge } from './employee-form-dialog'

const PAGE_SIZE = 50
type Query = NonNullable<paths['/api/employees']['get']['parameters']['query']>
type SortKey = NonNullable<Query['sort']>
type Dir = NonNullable<Query['dir']>
type Filter = { role: NonNullable<Query['role']>; status: NonNullable<Query['status']> }
type FacetKey = keyof Filter
type Dialog = { kind: 'form'; employee?: Employee } | { kind: 'import' }

const NO_FILTER: Filter = { role: [], status: [] }

// Facet order is the order of the buttons and chips.
const FACETS: { key: FacetKey; label: string; name: (value: string) => string }[] = [
  { key: 'role', label: 'Peran', name: (v) => ROLE_LABELS[v as Role] ?? v },
  { key: 'status', label: 'Status', name: (v) => (v === 'aktif' ? 'Aktif' : 'Nonaktif') },
]

// A column without a sort key has a plain header.
const COLUMNS: { key?: SortKey; label: string; cell: (e: Employee, open: (e: Employee) => void) => ReactNode }[] = [
  {
    key: 'name',
    label: 'Nama',
    cell: (e, open) => (
      // The row click is for the mouse; this button gives keyboard users the same way in.
      <button
        type="button"
        className="text-left hover:underline"
        onClick={(ev) => {
          ev.stopPropagation()
          open(e)
        }}
      >
        {e.name}
      </button>
    ),
  },
  { key: 'employeeNumber', label: 'NIP', cell: (e) => (e.employeeNumber ? <span className="font-mono">{e.employeeNumber}</span> : <Empty />) },
  { key: 'position', label: 'Jabatan', cell: (e) => e.position ?? <Empty /> },
  { label: 'Peran', cell: (e) => <RoleBadges roles={e.roles} /> },
  { key: 'email', label: 'Email', cell: (e) => e.email ?? <Empty /> },
  { label: 'No HP', cell: (e) => e.phone ?? <Empty /> },
  { key: 'status', label: 'Status', cell: (e) => <StatusBadge active={e.isActive} /> },
]

export function EmployeesPage() {
  const qc = useQueryClient()
  const { me } = useRouteContext({ from: '/_auth' })
  // Staf Akademik looks employees up; only Admin Sistem adds, edits or imports them (the API enforces the same)
  const canManage = me.roles.includes('admin_sistem')
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput.trim(), 300)
  const [filter, setFilter] = useState(NO_FILTER)
  const [sort, setSort] = useState<SortKey>('name')
  const [dir, setDir] = useState<Dir>('asc')
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [created, setCreated] = useState<{ email: string; temporaryPassword: string } | null>(null)

  const filterQuery = {
    search: search || undefined,
    role: filter.role.length ? filter.role : undefined,
    status: filter.status.length ? filter.status : undefined,
  }
  const query = { ...filterQuery, sort, dir, page, pageSize: PAGE_SIZE }
  const { data, isLoading, isError } = useQuery({
    queryKey: ['employees', query],
    queryFn: async () => unwrap(await api.GET('/api/employees', { params: { query } })),
    placeholderData: keepPreviousData,
  })

  const download = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.GET('/api/employees/export', { params: { query: { ...filterQuery, sort, dir } }, parseAs: 'blob' })
      // The export documents no error body type, so the error is narrowed to the standard shape unwrap reads.
      return unwrap<Blob>({ data, error: error as Parameters<typeof unwrap>[0]['error'], response })
    },
    onSuccess: (blob) => downloadBlob(blob, 'database-pegawai.xlsx'),
    onError: (e) => toast.error(e.message),
  })

  const changeFilter = (f: Filter) => {
    setFilter(f)
    setPage(1)
  }
  const toggle = (key: FacetKey, value: string) => {
    const list = filter[key] as string[]
    changeFilter({ ...filter, [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] })
  }
  const onSort = (key: SortKey) => {
    if (key === sort) setDir(dir === 'asc' ? 'desc' : 'asc')
    else {
      setSort(key)
      setDir('asc')
    }
    setPage(1)
  }
  const chips = FACETS.flatMap(({ key }) => (filter[key] as string[]).map((value) => ({ key, value })))
  const facetName = (key: FacetKey, value: string) => FACETS.find((f) => f.key === key)!.name(value)
  const items = data?.items ?? []
  const openId = dialog?.kind === 'form' ? dialog.employee?.userId : undefined

  return (
    // From md up the page fills the window (5rem = the shell's top bar and padding) and only the table scrolls.
    <div className="flex flex-col gap-4 md:h-[calc(100svh-5rem)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Database Pegawai</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
            Unduh Excel
          </Button>
          {canManage && (
            <>
              <Button variant="outline" onClick={() => setDialog({ kind: 'import' })}>
                Impor Excel
              </Button>
              <Button onClick={() => setDialog({ kind: 'form' })}>+ Tambah pegawai</Button>
            </>
          )}
        </div>
      </div>
      <Input
        className="max-w-xs"
        aria-label="Cari nama, NIP, jabatan atau email"
        placeholder="Cari nama, NIP, jabatan atau email"
        value={searchInput}
        onChange={(e) => {
          setSearchInput(e.target.value)
          setPage(1)
        }}
      />
      <div className="flex flex-wrap gap-2">
        {FACETS.map((facet) => (
          <FilterButton
            key={facet.key}
            facet={facet}
            counts={data?.facets[facet.key] ?? []}
            selected={filter[facet.key]}
            onToggle={(value) => toggle(facet.key, value)}
          />
        ))}
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map(({ key, value }) => (
            <button
              key={`${key}:${value}`}
              type="button"
              aria-label={`Hapus filter ${facetName(key, value)}`}
              className="inline-flex items-center gap-1 rounded-full border bg-muted px-2 py-0.5 text-xs"
              onClick={() => toggle(key, value)}
            >
              {facetName(key, value)}
              <XIcon className="size-3" />
            </button>
          ))}
          <Button variant="ghost" size="sm" onClick={() => changeFilter(NO_FILTER)}>
            Hapus semua filter
          </Button>
        </div>
      )}
      <div className="relative flex min-h-0 flex-col md:flex-1">
        {isError && !data ? (
          <p className="text-sm text-destructive">Gagal memuat pegawai.</p>
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-md border py-10 text-sm text-muted-foreground">
            <p>Tidak ada pegawai yang cocok</p>
            {(chips.length > 0 || search !== '') && (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchInput('')
                  changeFilter(NO_FILTER)
                }}
              >
                Hapus semua filter dan pencarian
              </Button>
            )}
          </div>
        ) : (
          // The box is the only scroller: the table's own overflow-x wrapper is turned off so the header can stick to this box.
          <div className="max-h-[70vh] overflow-auto rounded-md border md:max-h-full [&>[data-slot=table-container]]:overflow-visible">
            <Table>
              {/* A collapsed border stays behind when the header sticks, so the cells draw the line themselves. */}
              <TableHeader className="sticky top-0 z-10 bg-background [&_th]:shadow-[inset_0_-1px_0_var(--color-border)]">
                <TableRow>
                  {COLUMNS.map((c) => (
                    <TableHead key={c.label} aria-sort={c.key && sort === c.key ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                      {c.key ? (
                        <button type="button" className="inline-flex items-center gap-1 font-medium" onClick={() => onSort(c.key!)}>
                          {c.label}
                          {sort === c.key && (dir === 'asc' ? <ArrowUpIcon className="size-3.5" /> : <ArrowDownIcon className="size-3.5" />)}
                        </button>
                      ) : (
                        c.label
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((e) => (
                  <TableRow
                    key={e.userId}
                    className="cursor-pointer aria-[current=true]:bg-muted"
                    aria-current={e.userId === openId || undefined}
                    onClick={() => setDialog({ kind: 'form', employee: e })}
                  >
                    {COLUMNS.map((c) => (
                      <TableCell key={c.label}>{c.cell(e, (x) => setDialog({ kind: 'form', employee: x }))}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}

      {dialog?.kind === 'form' && (
        <EmployeeFormDialog
          key={dialog.employee?.userId ?? 'new'}
          employee={dialog.employee}
          canManage={canManage}
          onClose={() => setDialog(null)}
          onCreated={(r) => {
            setDialog(null)
            setCreated(r)
          }}
        />
      )}
      {dialog?.kind === 'import' && (
        <ImportDialog
          title="Impor Pegawai"
          templatePath="/api/employees/import-template"
          importPath="/api/employees/import"
          templateFilename="template-pegawai.xlsx"
          accountsFilename="akun-pegawai.xlsx"
          onImported={() => qc.invalidateQueries({ queryKey: ['employees'] })}
          onClose={() => setDialog(null)}
        />
      )}
      {created && <TemporaryPasswordDialog password={created.temporaryPassword} login={created.email} onClose={() => setCreated(null)} />}
    </div>
  )
}
