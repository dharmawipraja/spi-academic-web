import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { SortButton } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { useExcelDownload } from '@/hooks/use-excel-download'
import { useRowSort } from '@/hooks/use-row-sort'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { sortAria } from '@/lib/sort-rows'

type Counts = components['schemas']['KelasAbsensi']['rows'][number]['total']
const STATUSES = [['hadir', 'H', 'Hadir'], ['izin', 'I', 'Izin'], ['sakit', 'S', 'Sakit'], ['alpa', 'A', 'Alpa']] as const
const num = 'px-1.5 py-1 text-right tabular-nums'

/**
 * Rekap absensi of a kelas (SAK-13): each of its classes this semester, every number that class's own rekap, and the
 * totals. Many classes scroll sideways inside the box; the student column stays. In NIM order until Mahasiswa (by name) or
 * a Total column is clicked, so the most Alpa are quick to find.
 */
export function KelasAbsensi({ cohortId, termId }: { cohortId: string; termId: string }) {
  const query = useQuery({
    queryKey: ['cohorts', cohortId, 'attendance-summary', termId],
    queryFn: async () => unwrap(await api.GET('/api/cohorts/{id}/attendance-summary', { params: { path: { id: cohortId }, query: { termId } } })),
  })
  const download = useExcelDownload('rekap-absensi.xlsx', () =>
    api.GET('/api/cohorts/{id}/attendance-summary/export', { params: { path: { id: cohortId }, query: { termId } }, parseAs: 'blob' }))
  const { data } = query
  const sorted = useRowSort(data?.rows ?? [], {
    name: (r) => r.name, hadir: (r) => r.total.hadir, izin: (r) => r.total.izin, sakit: (r) => r.total.sakit, alpa: (r) => r.total.alpa, empty: (r) => r.total.empty,
  })
  const sortable = (key: NonNullable<typeof sorted.sort>, label: ReactNode) => <SortButton label={label} sorted={sorted.sort === key} dir={sorted.dir} onSort={() => sorted.sortBy(key)} />

  if (!data) return <p className={`text-sm ${query.isError ? 'text-destructive' : 'text-muted-foreground'}`}>{query.isError ? 'Gagal memuat rekap absensi.' : 'Memuat…'}</p>
  if (!data.classes.length) return <p className="text-sm text-muted-foreground">Kelas ini belum punya kelas kuliah di semester ini.</p>
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Pertemuan yang sudah berlangsung dan tidak dibatalkan, sama dengan rekap tiap kelas kuliah. Hanya catatan; tidak dihitung ke nilai.
        </p>
        <Button size="sm" variant="outline" disabled={download.isPending || !data.rows.length} onClick={() => download.mutate()}>
          Unduh Excel
        </Button>
      </div>
      {!data.rows.length ? (
        <p className="text-sm text-muted-foreground">Belum ada mahasiswa di kelas kuliahnya.</p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-max min-w-full text-sm">
            <caption className="sr-only">Rekap absensi per mata kuliah: H hadir, I izin, S sakit, A alpa</caption>
            <thead className="bg-muted/50 text-left">
              <tr>
                <th scope="col" rowSpan={2} className="sticky left-0 z-10 bg-muted p-2 align-bottom" aria-sort={sortAria(sorted.sort === 'name', sorted.dir)}>{sortable('name', 'Mahasiswa')}</th>
                {data.classes.map((c) => (
                  <th key={c.offeringId} scope="colgroup" colSpan={4} title={c.name} className="border-l px-1.5 pt-2 text-center font-medium">{c.code}</th>
                ))}
                <th scope="colgroup" colSpan={5} className="border-l px-1.5 pt-2 text-center font-medium">Total</th>
              </tr>
              <tr className="text-xs text-muted-foreground">
                {data.classes.map((c) =>
                  STATUSES.map(([s, short, label], i) => (
                    <th key={`${c.offeringId}${s}`} scope="col" className={`${num} font-normal ${i === 0 ? 'border-l' : ''}`}><abbr title={label} className="no-underline">{short}</abbr></th>
                  )))}
                {STATUSES.map(([s, short, label], i) => (
                  <th key={s} scope="col" className={`${num} pl-4 ${i === 0 ? 'border-l' : ''}`} aria-sort={sortAria(sorted.sort === s, sorted.dir)}>
                    {sortable(s, <abbr title={label} className="no-underline">{short}</abbr>)}
                  </th>
                ))}
                <th scope="col" className={`${num} pl-4`} aria-sort={sortAria(sorted.sort === 'empty', sorted.dir)}>{sortable('empty', 'Belum diisi')}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.rows.map((r) => (
                <tr key={r.studentProfileId} className={`border-t ${r.left ? 'text-muted-foreground' : ''}`}>
                  <th scope="row" className="sticky left-0 bg-background p-2 text-left font-normal whitespace-nowrap">
                    {r.name} <span className="font-mono text-xs text-muted-foreground">{r.nim}</span>
                    {r.left && <span className="block text-xs">berhenti ikut</span>}
                  </th>
                  {r.cells.map((c, i) => <Cells key={data.classes[i]?.offeringId ?? i} counts={c} />)}
                  <Cells counts={r.total} />
                  <td className={`${num} ${r.total.empty > 0 ? 'text-amber-700 dark:text-amber-400' : ''}`}>{r.total.empty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** One class's four numbers; a student never on that class gets one dot across them */
function Cells({ counts }: { counts: Counts | null }) {
  if (!counts) return <td colSpan={4} className="border-l px-1.5 py-1 text-center text-muted-foreground" aria-label="Tidak ikut kelas kuliah ini">·</td>
  return STATUSES.map(([s], i) => <td key={s} className={`${num} ${i === 0 ? 'border-l' : ''}`}>{counts[s]}</td>)
}
