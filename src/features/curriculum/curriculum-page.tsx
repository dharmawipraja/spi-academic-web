import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import { ImportDialog } from '@/components/import-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, unwrap } from '@/lib/api/client'
import { type Level, LEVEL_LABELS, LEVEL_SEMESTERS, LEVELS } from '@/lib/labels'
import { useJurusan } from '../master/lookups'
import { PackageEditor, type PackageCourse } from './package-editor'

const route = getRouteApi('/_auth/manajemen/kurikulum')

export function CurriculumPage() {
  const qc = useQueryClient()
  const { data: jurusan } = useJurusan()
  const navigate = route.useNavigate()
  const { jurusanId, level = 'd1' } = route.useSearch()
  const setJurusanId = (v: string) => navigate({ search: (s) => ({ ...s, jurusanId: v }), replace: true })
  const setLevel = (v: Level) => navigate({ search: (s) => ({ ...s, level: v === 'd1' ? undefined : v }), replace: true })
  const [editing, setEditing] = useState<number | null>(null)
  const [importing, setImporting] = useState(false)
  const selected = jurusanId ?? jurusan?.items[0]?.id

  const { data, error } = useQuery({
    queryKey: ['curriculum-packages', selected, level],
    queryFn: async () =>
      unwrap(await api.GET('/api/curriculum-packages', { params: { query: { jurusanId: selected, level, pageSize: 100 } } })),
    enabled: !!selected,
    // The page shows the error itself, in place of the packages
    meta: { errorToast: false },
  })
  const semesters = Array.from({ length: LEVEL_SEMESTERS[level] }, (_, i) => i + 1)
  const forSemester = (s: number) => data?.items.find((p) => p.semester === s)
  const editingCourses: PackageCourse[] = editing ? (forSemester(editing)?.courses ?? []) : []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Paket Kurikulum</h1>
        <Button variant="outline" onClick={() => setImporting(true)}>
          Impor
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Select value={selected ?? ''} onValueChange={setJurusanId}>
          <SelectTrigger className="w-64" aria-label="Jurusan">
            <SelectValue placeholder="Pilih jurusan" />
          </SelectTrigger>
          <SelectContent>
            {jurusan?.items.map((j) => (
              <SelectItem key={j.id} value={j.id}>
                {j.code} - {j.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={level} onValueChange={(v) => setLevel(v as Level)}>
          <SelectTrigger className="w-32" aria-label="Program">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LEVELS.map((l) => (
              <SelectItem key={l} value={l}>
                {LEVEL_LABELS[l]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {jurusan && jurusan.items.length === 0 && (
        <p className="rounded-md border bg-muted/50 p-3 text-sm">
          Belum ada jurusan. Tambahkan dulu di halaman{' '}
          <Link to="/manajemen/jurusan" className="underline underline-offset-4">
            Jurusan
          </Link>
          , lalu isi paket kurikulumnya di sini.
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {selected && !data && (
          <p className="text-sm text-muted-foreground md:col-span-2">{error ? error.message : 'Memuat...'}</p>
        )}
        {selected &&
          data &&
          semesters.map((s) => {
            const pkg = forSemester(s)
            return (
              <Card key={s}>
                <CardHeader className="flex-row items-center justify-between">
                  <CardTitle>Semester {s}</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => setEditing(s)}>
                    Ubah
                  </Button>
                </CardHeader>
                <CardContent className="flex flex-col gap-2 text-sm">
                  <ul className="flex flex-col gap-1">
                    {pkg?.courses.map((c) => (
                      <li key={c.id}>
                        {c.code} - {c.name} ({c.sks} SKS)
                      </li>
                    ))}
                  </ul>
                  <p className="font-medium">Total {pkg?.totalSks ?? 0} SKS</p>
                </CardContent>
              </Card>
            )
          })}
      </div>

      {editing && selected && data && (
        <PackageEditor
          // remount per semester so the draft starts from the saved courses
          key={`${selected}-${level}-${editing}`}
          jurusanId={selected}
          level={level}
          semester={editing}
          title={`Ubah paket ${jurusan?.items.find((j) => j.id === selected)?.code ?? ''} ${LEVEL_LABELS[level]} semester ke-${editing}`}
          courses={editingCourses}
          onClose={() => setEditing(null)}
        />
      )}
      {importing && (
        <ImportDialog
          title="Impor Paket Kurikulum"
          templatePath="/api/curriculum-packages/import-template"
          importPath="/api/curriculum-packages/import"
          templateFilename="template-kurikulum.xlsx"
          onImported={() => qc.invalidateQueries({ queryKey: ['curriculum-packages'] })}
          onClose={() => setImporting(false)}
        />
      )}
    </div>
  )
}
