import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { ImportDialog } from '@/components/import-dialog'
import { Pager } from '@/components/pager'
import { TemporaryPasswordDialog } from '@/components/temporary-password-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import { EMPLOYEE_ROLES, ROLE_LABELS } from '@/lib/roles'
import { type Employee, EmployeeFormDialog } from './employee-form-dialog'

const PAGE_SIZE = 20
type Dialog = { kind: 'form'; employee?: Employee } | { kind: 'import' }

export function EmployeesPage() {
  const qc = useQueryClient()
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [role, setRole] = useState<Employee['roles'][number] | undefined>()
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [created, setCreated] = useState<{ email: string; temporaryPassword: string } | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [searchInput])

  const params = { page, pageSize: PAGE_SIZE, search: search || undefined, role }
  const { data, isLoading } = useQuery({
    queryKey: ['employees', params],
    queryFn: async () => unwrap(await api.GET('/api/employees', { params: { query: params } })),
    placeholderData: keepPreviousData,
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Pegawai</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setDialog({ kind: 'import' })}>
            Impor
          </Button>
          <Button onClick={() => setDialog({ kind: 'form' })}>Tambah Pegawai</Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Cari nama, NIP, atau email" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        <Select
          value={role ?? 'all'}
          onValueChange={(v) => {
            setRole(v === 'all' ? undefined : (v as typeof role))
            setPage(1)
          }}
        >
          <SelectTrigger className="w-48" aria-label="Filter peran">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua peran</SelectItem>
            {EMPLOYEE_ROLES.map((r) => (
              <SelectItem key={r} value={r}>
                {ROLE_LABELS[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>NIP</TableHead>
              <TableHead>Jabatan</TableHead>
              <TableHead>Peran</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.items.map((e) => (
              <TableRow key={e.userId}>
                <TableCell>{e.name}</TableCell>
                <TableCell>{e.email ?? '-'}</TableCell>
                <TableCell>{e.employeeNumber ?? '-'}</TableCell>
                <TableCell>{e.position ?? '-'}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {e.roles.map((r) => (
                      <Badge key={r} variant="secondary">
                        {ROLE_LABELS[r]}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant={e.isActive ? 'secondary' : 'outline'}>{e.isActive ? 'Aktif' : 'Nonaktif'}</Badge>
                </TableCell>
                <TableCell>
                  <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'form', employee: e })}>
                    Ubah
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {(isLoading || data?.items.length === 0) && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  {isLoading ? 'Memuat...' : 'Tidak ada pegawai.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}

      {dialog?.kind === 'form' && (
        <EmployeeFormDialog
          employee={dialog.employee}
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
