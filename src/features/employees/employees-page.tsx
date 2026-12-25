import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, useRouteContext } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { type Column, DataTable, OpenButton } from '@/components/data-table'
import { Empty } from '@/components/detail-sections'
import { FilterBar } from '@/components/filter-button'
import { ImportDialog } from '@/components/import-dialog'
import { Pager } from '@/components/pager'
import { TemporaryPasswordDialog } from '@/components/temporary-password-dialog'
import { DiscardDialog } from '@/components/unsaved-changes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import { downloadBlob } from '@/lib/download'
import type { Employee } from '@/lib/employee-form'
import { EMPLOYEE_FACETS, type EMPLOYEE_SORTS } from '@/lib/employee-filter'
import { apiFilter } from '@/lib/list-search'
import { useListSearch } from '@/hooks/use-list-search'
import { employeesLabel } from '@/lib/roles'
import { RoleBadges, StatusBadge } from './employee-badges'
import { EmployeePanel } from './employee-panel'
import { type Created, NewEmployeePanel } from './new-employee-panel'

const PAGE_SIZE = 50
const route = getRouteApi('/_auth/manajemen/pegawai')
type Dialog = { kind: 'form'; employee?: Employee } | { kind: 'import' }

const COLUMNS: Column<Employee, (typeof EMPLOYEE_SORTS)[number]>[] = [
  { key: 'name', label: 'Nama', cell: (e, open) => <OpenButton onOpen={() => open(e)}>{e.name}</OpenButton> },
  { key: 'employeeNumber', label: 'NIP', cell: (e) => (e.employeeNumber ? <span className="font-mono">{e.employeeNumber}</span> : <Empty />) },
  { key: 'position', label: 'Jabatan', cell: (e) => e.position ?? <Empty /> },
  { label: 'Mata kuliah', cell: (e) => (e.courses.length ? <span className="font-mono">{e.courses.map((c) => c.code).join(', ')}</span> : <Empty />) },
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
  // Staf Akademik alone sees only dosen (the API narrows the list), so the page is called Dosen and has no Peran filter
  const label = employeesLabel(me.roles)
  const facets = label === 'Dosen' ? EMPLOYEE_FACETS.filter((f) => f.key !== 'role') : EMPLOYEE_FACETS
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), 'name')
  const filterQuery = apiFilter(search)
  const query = { ...filterQuery, sort: list.sort, dir: list.dir, page: list.page, pageSize: PAGE_SIZE }
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [created, setCreated] = useState<Created | null>(null)
  // The open panel has unsaved typed changes: another row, Tambah or Impor asks before replacing it
  const [dirty, setDirty] = useState(false)
  const [replacing, setReplacing] = useState<Dialog | null>(null)
  const replaceWith = (next: Dialog) => {
    if (dialog?.kind === 'form' && next.kind === 'form' && dialog.employee?.userId === next.employee?.userId) return
    if (dirty) setReplacing(next)
    else setDialog(next)
  }

  const { data, isLoading, isError } = useQuery({
    queryKey: ['employees', query],
    queryFn: async () => unwrap(await api.GET('/api/employees', { params: { query } })),
    placeholderData: keepPreviousData,
  })

  const download = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.GET('/api/employees/export', { params: { query: { ...filterQuery, sort: list.sort, dir: list.dir } }, parseAs: 'blob' })
      // The export documents no error body type, so the error is narrowed to the standard shape unwrap reads.
      return unwrap<Blob>({ data, error: error as Parameters<typeof unwrap>[0]['error'], response })
    },
    onSuccess: (blob) => downloadBlob(blob, `database-${label.toLowerCase()}.xlsx`),
    onError: (e) => toast.error(e.message),
  })

  const items = data?.items ?? []
  const filtering = list.text !== '' || facets.some((f) => search[f.key]?.length)

  return (
    // From md up the page fills the window (5rem = the shell's top bar and padding) and only the table scrolls.
    <div className="flex flex-col gap-4 md:h-[calc(100svh-5rem)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Database {label}</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
            Unduh Excel
          </Button>
          {canManage && (
            <>
              <Button variant="outline" onClick={() => replaceWith({ kind: 'import' })}>
                Impor Excel
              </Button>
              <Button onClick={() => replaceWith({ kind: 'form' })}>+ Tambah pegawai</Button>
            </>
          )}
        </div>
      </div>
      <Input
        className="max-w-xs"
        aria-label="Cari nama, NIP, jabatan, email atau mata kuliah"
        placeholder="Cari nama, NIP, jabatan, email atau mata kuliah"
        value={list.text}
        onChange={(e) => list.setText(e.target.value)}
      />
      <FilterBar facets={facets} counts={data?.facets} selected={search} onToggle={list.toggle} onClear={() => list.clearFilters(facets.map((f) => f.key))} />
      <div className="relative flex min-h-0 flex-col md:flex-1">
        {isError && !data ? (
          <p className="text-sm text-destructive">Gagal memuat {label.toLowerCase()}.</p>
        ) : isLoading ? (
          <p className="text-sm text-muted-foreground">Memuat...</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-md border py-10 text-sm text-muted-foreground">
            <p>Tidak ada {label.toLowerCase()} yang cocok</p>
            {filtering && (
              <Button variant="outline" onClick={list.clearAll}>
                Hapus semua filter dan pencarian
              </Button>
            )}
          </div>
        ) : (
          <DataTable
            rows={items}
            rowKey={(e) => e.userId}
            columns={COLUMNS}
            sort={list.sort}
            dir={list.dir}
            onSort={list.sortBy}
            onOpen={(e) => replaceWith({ kind: 'form', employee: e })}
            openId={dialog?.kind === 'form' ? dialog.employee?.userId : undefined}
          />
        )}
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}

      {dialog?.kind === 'form' &&
        (dialog.employee ? (
          <EmployeePanel key={dialog.employee.userId} employee={dialog.employee} dirty={dirty} onDirtyChange={setDirty} onClose={() => setDialog(null)} />
        ) : (
          <NewEmployeePanel
            dirty={dirty}
            onDirtyChange={setDirty}
            onClose={() => setDialog(null)}
            onCreated={(r) => {
              setDialog(null)
              setCreated(r)
            }}
          />
        ))}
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
      {replacing && (
        <DiscardDialog
          onConfirm={() => {
            setDialog(replacing)
            setReplacing(null)
          }}
          onClose={() => setReplacing(null)}
        />
      )}
      {created && <TemporaryPasswordDialog password={created.temporaryPassword} login={created.employee.email ?? undefined} emailStatus={created.emailStatus} onClose={() => setCreated(null)} />}
    </div>
  )
}
