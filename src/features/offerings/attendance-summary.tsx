import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from '@/lib/api/client'

/** Rekap absensi: each student's statuses over the meetings held so far, and how many of those are still empty. */
export function AttendanceSummary({ offeringId }: { offeringId: string }) {
  const { data } = useQuery({
    queryKey: ['class-offerings', offeringId, 'attendance-summary'],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/{id}/attendance-summary', { params: { path: { id: offeringId } } })),
  })
  if (!data?.items.length) return null
  return (
    <section id="rekap-absensi" className="flex flex-col gap-2">
      <h2 className="font-medium">Rekap absensi</h2>
      <p className="text-sm text-muted-foreground">Pertemuan yang sudah berlangsung dan tidak dibatalkan. Hanya catatan; tidak dihitung ke nilai.</p>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th scope="col" className="p-2 font-medium">Mahasiswa</th>
              <th scope="col" className="p-2 text-right font-medium">Hadir</th>
              <th scope="col" className="p-2 text-right font-medium">Izin</th>
              <th scope="col" className="p-2 text-right font-medium">Sakit</th>
              <th scope="col" className="p-2 text-right font-medium">Alpa</th>
              <th scope="col" className="p-2 text-right font-medium">Belum diisi</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((r) => (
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
