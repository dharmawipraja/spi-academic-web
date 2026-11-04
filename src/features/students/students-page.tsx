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
import { useCohorts, useJurusan } from '@/features/master/lookups'
import { api, unwrap } from '@/lib/api/client'
import { LEVEL_LABELS, LEVELS, type Level, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { type Student, StudentFormDialog } from './student-form-dialog'

const PAGE_SIZE = 20
type Status = keyof typeof STUDENT_STATUS_LABELS
type Dialog = { kind: 'form'; student?: Student } | { kind: 'import' }

export function StudentsPage() {
  const qc = useQueryClient()
  const jurusan = useJurusan()
  const cohorts = useCohorts()
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [jurusanId, setJurusanId] = useState<string | undefined>()
  const [level, setLevel] = useState<Level | undefined>()
  const [cohortId, setCohortId] = useState<string | undefined>()
  const [status, setStatus] = useState<Status | undefined>()
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [created, setCreated] = useState<{ nim: string; temporaryPassword: string } | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [searchInput])

  const params = { page, pageSize: PAGE_SIZE, search: search || undefined, jurusanId, level, cohortId, status }
  const { data, isLoading } = useQuery({
    queryKey: ['students', params],
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query: params } })),
    placeholderData: keepPreviousData,
  })

  // Builds a "Semua ..." filter select; picking "all" clears the filter.
  const filter = <T extends string>(label: string, all: string, value: T | undefined, set: (v: T | undefined) => void, options: [T, string][], width = 'w-40') => (
    <Select
      value={value ?? 'all'}
      onValueChange={(v) => {
        set(v === 'all' ? undefined : (v as T))
        setPage(1)
      }}
    >
      <SelectTrigger className={width} aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{all}</SelectItem>
        {options.map(([v, text]) => (
          <SelectItem key={v} value={v}>
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Mahasiswa</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setDialog({ kind: 'import' })}>
            Impor
          </Button>
          <Button onClick={() => setDialog({ kind: 'form' })}>Tambah Mahasiswa</Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder="Cari nama, NIM, atau email" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        {filter('Filter jurusan', 'Semua jurusan', jurusanId, setJurusanId, jurusan.data?.items.map((j) => [j.id, j.code]) ?? [])}
        {filter('Filter jenjang', 'Semua jenjang', level, setLevel, LEVELS.map((l) => [l, LEVEL_LABELS[l]]))}
        {filter('Filter kelas', 'Semua kelas', cohortId, setCohortId, cohorts.data?.items.map((c) => [c.id, c.name]) ?? [], 'w-48')}
        {filter('Filter status', 'Semua status', status, setStatus, Object.entries(STUDENT_STATUS_LABELS) as [Status, string][])}
      </div>
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>NIM</TableHead>
              <TableHead>Nama</TableHead>
              <TableHead>Kelas</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.items.map((s) => (
              <TableRow key={s.id}>
                <TableCell>{s.nim}</TableCell>
                <TableCell>{s.name}</TableCell>
                <TableCell>{s.cohort?.name ?? '-'}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{STUDENT_STATUS_LABELS[s.status]}</Badge>
                </TableCell>
                <TableCell>
                  <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'form', student: s })}>
                    Ubah
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {(isLoading || data?.items.length === 0) && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  {isLoading ? 'Memuat...' : 'Tidak ada mahasiswa.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}

      {dialog?.kind === 'form' && (
        <StudentFormDialog
          student={dialog.student}
          onClose={() => setDialog(null)}
          onCreated={(r) => {
            setDialog(null)
            setCreated(r)
          }}
        />
      )}
      {dialog?.kind === 'import' && (
        <ImportDialog
          title="Impor Mahasiswa"
          templatePath="/api/students/import-template"
          importPath="/api/students/import"
          templateFilename="template-mahasiswa.xlsx"
          accountsFilename="akun-mahasiswa.xlsx"
          onImported={() => qc.invalidateQueries({ queryKey: ['students'] })}
          onClose={() => setDialog(null)}
        />
      )}
      {created && <TemporaryPasswordDialog password={created.temporaryPassword} login={created.nim} onClose={() => setCreated(null)} />}
    </div>
  )
}
