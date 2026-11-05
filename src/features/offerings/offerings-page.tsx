import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useCohorts } from '@/features/master/lookups'
import { api, unwrap } from '@/lib/api/client'
import { formatSlot } from '@/lib/schedule'
import { GenerateDialog } from './generate-dialog'

const PAGE_SIZE = 20

export function OfferingsPage() {
  const cohorts = useCohorts()
  const terms = useQuery({
    queryKey: ['terms', 'all'],
    queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { pageSize: 100 } } })),
  })
  const [pickedTerm, setPickedTerm] = useState<string | undefined>()
  const [cohortId, setCohortId] = useState<string | undefined>()
  const [page, setPage] = useState(1)
  const [generating, setGenerating] = useState(false)

  // Default to the active term, else the newest (the API lists newest first).
  const termId = pickedTerm ?? (terms.data?.items.find((t) => t.isActive) ?? terms.data?.items[0])?.id

  const { data, isLoading, isError } = useQuery({
    queryKey: ['class-offerings', termId, cohortId, page],
    enabled: !!termId,
    queryFn: async () => unwrap(await api.GET('/api/class-offerings', { params: { query: { termId: termId as string, cohortId, page, pageSize: PAGE_SIZE } } })),
    placeholderData: keepPreviousData,
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Kelas Kuliah</h1>
        <Button disabled={!termId} onClick={() => setGenerating(true)}>
          Buat kelas kuliah
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Select
          value={termId ?? ''}
          onValueChange={(v) => {
            setPickedTerm(v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-56" aria-label="Filter semester">
            <SelectValue placeholder="Pilih semester" />
          </SelectTrigger>
          <SelectContent>
            {terms.data?.items.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={cohortId ?? 'all'}
          onValueChange={(v) => {
            setCohortId(v === 'all' ? undefined : v)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-48" aria-label="Filter kelas">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua kelas</SelectItem>
            {cohorts.data?.items.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {terms.isError || isError ? (
        <p className="text-sm text-destructive">Gagal memuat kelas kuliah.</p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mata Kuliah</TableHead>
                <TableHead>Kelas</TableHead>
                <TableHead>Dosen</TableHead>
                <TableHead>Jadwal</TableHead>
                <TableHead>Mahasiswa</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.items.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link to="/manajemen/kelas-kuliah/$id" params={{ id: o.id }} className="font-medium underline-offset-4 hover:underline">
                      {o.course.code} {o.course.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {o.cohort.name}
                    <span className="text-muted-foreground"> (Semester {o.semester})</span>
                  </TableCell>
                  <TableCell>{o.lecturers.length ? o.lecturers.map((l) => l.name).join(', ') : 'Belum ada'}</TableCell>
                  <TableCell>
                    {o.slots.length ? o.slots.map((s) => <div key={`${s.day}${s.startsAt}`}>{formatSlot(s)}</div>) : 'Belum ada'}
                  </TableCell>
                  <TableCell>{o.studentCount}</TableCell>
                </TableRow>
              ))}
              {(isLoading || data?.items.length === 0) && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    {isLoading ? 'Memuat...' : 'Belum ada kelas kuliah.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />}

      {generating && termId && <GenerateDialog termId={termId} onClose={() => setGenerating(false)} />}
    </div>
  )
}
