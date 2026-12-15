import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTable } from '@/components/data-table'
import { ImportDialog } from '@/components/import-dialog'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useJurusan } from '@/features/jurusan/use-jurusan'
import { api, unwrap } from '@/lib/api/client'
import { INTAKE_WAVE_LABELS, INTAKE_WAVES, cohortInUse, programsLabel, type IntakeWave } from '@/lib/labels'
import { useListSearch } from '@/hooks/use-list-search'
import { type Cohort, CohortFormDialog } from './cohort-form-dialog'

const PAGE_SIZE = 20
type Dialog = { kind: 'form'; cohort?: Cohort } | { kind: 'delete'; cohort: Cohort } | { kind: 'import' }
const route = getRouteApi('/_auth/manajemen/kelas/')

export function CohortsPage() {
  const qc = useQueryClient()
  const jurusan = useJurusan()
  // Filters, sort and page live in the URL, so a refresh or Back keeps them; with no sort the API's order stays (newest intake first)
  const navigate = route.useNavigate()
  const search = route.useSearch()
  const list = useListSearch(search, (fn) => navigate({ search: fn, replace: true }), '')
  const { jurusanId, wave, year = '' } = search
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const params = { page: list.page, pageSize: PAGE_SIZE, sort: search.sort, dir: search.dir, jurusanId, intakeWave: wave, intakeYear: /^\d{4}$/.test(year) ? Number(year) : undefined }
  const query = useQuery({
    queryKey: ['cohorts', params],
    queryFn: async () => unwrap(await api.GET('/api/cohorts', { params: { query: params } })),
    placeholderData: keepPreviousData,
  })
  const { data } = query
  const remove = useMutation({
    mutationFn: async (id: string) => unwrap(await api.DELETE('/api/cohorts/{id}', { params: { path: { id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cohorts'] }),
    onError: (e) => toast.error(e.message),
    onSettled: () => setDialog(null),
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Kelas</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setDialog({ kind: 'import' })}>
            Impor
          </Button>
          <Button onClick={() => setDialog({ kind: 'form' })}>Tambah Kelas</Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Select
          value={jurusanId ?? 'all'}
          onValueChange={(v) => list.set({ jurusanId: v === 'all' ? undefined : v })}
        >
          <SelectTrigger className="w-48" aria-label="Filter jurusan">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua jurusan</SelectItem>
            {jurusan.data?.items.map((j) => (
              <SelectItem key={j.id} value={j.id}>
                {j.code}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={wave ?? 'all'} onValueChange={(v) => list.set({ wave: v === 'all' ? undefined : (v as IntakeWave) })}>
          <SelectTrigger className="w-40" aria-label="Filter gelombang masuk">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua gelombang</SelectItem>
            {INTAKE_WAVES.map((w) => (
              <SelectItem key={w} value={w}>
                {INTAKE_WAVE_LABELS[w]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          className="w-36"
          inputMode="numeric"
          maxLength={4}
          placeholder="Tahun masuk"
          aria-label="Filter tahun masuk"
          value={year}
          onChange={(e) => list.set({ year: e.target.value.trim() })}
        />
      </div>
      <DataTable
        rows={data?.items ?? []}
        rowKey={(c) => c.id}
        sort={search.sort}
        dir={list.dir}
        onSort={list.sortBy}
        query={query}
        empty="Tidak ada kelas."
        columns={[
          {
            key: 'label',
            label: 'Kelas',
            cell: (c) => (
              <Link to="/manajemen/kelas/$id" params={{ id: c.id }} className="underline-offset-4 hover:underline">
                {c.name}
              </Link>
            ),
          },
          // The name is staff's own code, so the jurusan and intake it belongs to are spelled out here
          { key: 'angkatan', label: 'Angkatan', cell: (c) => `${c.jurusan.code} ${c.intakeYear} ${INTAKE_WAVE_LABELS[c.intakeWave]}` },
          { label: 'Program', cell: (c) => programsLabel(c.programs, c.graduateCount) },
          { key: 'currentSemester', label: 'Semester sekarang', cell: (c) => `Semester ke-${c.currentSemester}` },
          {
            key: 'studentCount',
            label: 'Mahasiswa',
            cell: (c) => (
              <Link to="/manajemen/mahasiswa" search={{ kelas: [c.id] }} className="tabular-nums underline-offset-4 hover:underline" aria-label={`Mahasiswa ${c.name}`}>
                {c.studentCount}
                {c.studentCount > 0 && <span className="text-muted-foreground"> ({c.inHouseCount} In house)</span>}
              </Link>
            ),
          },
          {
            label: 'Aksi',
            cell: (c) => {
              // A kelas in use can't go: Hapus says why instead of being refused after the confirm (SAK-102)
              const held = cohortInUse(c)
              return (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" aria-label={`Ubah ${c.name}`} onClick={() => setDialog({ kind: 'form', cohort: c })}>
                    Ubah
                  </Button>
                  <span title={held ?? undefined}>
                    <Button variant="outline" size="sm" aria-label={`Hapus ${c.name}`} disabled={!!held} aria-describedby={held ? `hapus-${c.id}` : undefined} onClick={() => setDialog({ kind: 'delete', cohort: c })}>
                      Hapus
                    </Button>
                    {held && <span id={`hapus-${c.id}`} className="sr-only">{held}</span>}
                  </span>
                </div>
              )
            },
          },
        ]}
      />
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={list.setPage} />}

      {dialog?.kind === 'form' && <CohortFormDialog cohort={dialog.cohort} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Hapus kelas?"
          description={`Kelas ${dialog.cohort.name} akan dihapus.`}
          confirmLabel="Hapus"
          pending={remove.isPending}
          onConfirm={() => remove.mutate(dialog.cohort.id)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'import' && (
        <ImportDialog
          title="Impor Kelas"
          templatePath="/api/cohorts/import-template"
          importPath="/api/cohorts/import"
          templateFilename="template-kelas.xlsx"
          onImported={() => qc.invalidateQueries({ queryKey: ['cohorts'] })}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
