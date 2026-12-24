import { useQuery } from '@tanstack/react-query'
import { SortButton } from '@/components/data-table'
import { api, unwrap } from '@/lib/api/client'
import { sortAria, sortRows } from '@/lib/sort-rows'
import { useRowSort } from '@/hooks/use-row-sort'

type Key = 'name' | 'hadir' | 'izin' | 'sakit' | 'alpa' | 'empty'
const COLUMNS: { key: Key; label: string }[] = [
  { key: 'hadir', label: 'Hadir' }, { key: 'izin', label: 'Izin' }, { key: 'sakit', label: 'Sakit' }, { key: 'alpa', label: 'Alpa' }, { key: 'empty', label: 'Belum diisi' },
]

/** Rekap absensi: each student's statuses over the meetings held so far, and how many of those are still empty. */
export function AttendanceSummary({ offeringId }: { offeringId: string }) {
  const { data, isError } = useQuery({
    queryKey: ['class-offerings', offeringId, 'attendance-summary'],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/{id}/attendance-summary', { params: { path: { id: offeringId } } })),
  })
  // By NIM until a column header is clicked, like the Mahasiswa list; the API sends them by name
  const items = sortRows(data?.items ?? [], (r) => r.nim, 'asc')
  const sorted = useRowSort(items, { name: (r) => r.name, hadir: (r) => r.hadir, izin: (r) => r.izin, sakit: (r) => r.sakit, alpa: (r) => r.alpa, empty: (r) => r.empty })
  if (!data && isError) {
    return (
      <section id="rekap-absensi" className="flex flex-col gap-2">
        <h2 className="font-medium">Rekap absensi</h2>
        <p className="text-sm text-destructive">Gagal memuat rekap absensi.</p>
      </section>
    )
  }
  if (!items.length) return null
  return (
    <section id="rekap-absensi" className="flex flex-col gap-2">
      <h2 className="font-medium">Rekap absensi</h2>
      <p className="text-sm text-muted-foreground">Pertemuan yang sudah berlangsung dan tidak dibatalkan. Hanya catatan; tidak dihitung ke nilai.</p>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th scope="col" className="p-2" aria-sort={sortAria(sorted.sort === 'name', sorted.dir)}>
                <SortButton label="Mahasiswa" sorted={sorted.sort === 'name'} dir={sorted.dir} onSort={() => sorted.sortBy('name')} />
              </th>
              {COLUMNS.map((c) => (
                <th key={c.key} scope="col" className="p-2 text-right" aria-sort={sortAria(sorted.sort === c.key, sorted.dir)}>
                  <SortButton label={c.label} sorted={sorted.sort === c.key} dir={sorted.dir} onSort={() => sorted.sortBy(c.key)} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.rows.map((r) => (
              <tr key={r.studentProfileId} className="border-t">
                <th scope="row" className="p-2 text-left font-normal">
                  {r.name} <span className="font-mono text-xs text-muted-foreground">{r.nim}</span>
                </th>
                <td className="p-2 text-right tabular-nums">{r.hadir}</td>
                <td className="p-2 text-right tabular-nums">{r.izin}</td>
                <td className="p-2 text-right tabular-nums">{r.sakit}</td>
                <td className="p-2 text-right tabular-nums">{r.alpa}</td>
                <td className={`p-2 text-right tabular-nums ${r.empty > 0 ? 'text-amber-700 dark:text-amber-400' : ''}`}>{r.empty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
