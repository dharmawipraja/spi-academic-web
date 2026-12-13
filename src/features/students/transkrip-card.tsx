import { useQuery } from '@tanstack/react-query'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import { failedText, ipkText, missingText, notTakenText, numberText } from '@/lib/transkrip'

/** The transkrip as the API computes it: SPI's columns, then TOTAL and IPK. Before Lulus the IPK is only so far. */
export function TranskripCard({ profileId, lulus }: { profileId: string; lulus: boolean }) {
  const { data, isError } = useQuery({
    queryKey: ['students', profileId, 'transkrip'],
    queryFn: async () => unwrap(await api.GET('/api/students/{id}/transkrip', { params: { path: { id: profileId } } })),
  })
  const missing = data && missingText(data.missing)
  const failed = data && failedText(data.failed)
  // Once Lulus, the kurikulum courses never taken here keep the transkrip from its number until imported (SAK-70); before
  // that they include semesters still to come, so they stay in the count only
  const notTaken = data && lulus ? notTakenText(data.notTaken) : null
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4" aria-labelledby="transkrip">
      <h2 id="transkrip" className="font-medium">Transkrip</h2>
      {isError && <p className="text-sm text-destructive">Transkrip gagal dimuat.</p>}
      {data && (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>No</TableHead>
                <TableHead>Mata kuliah</TableHead>
                <TableHead className="text-right">Kredit</TableHead>
                <TableHead className="text-right">Angka</TableHead>
                <TableHead>Huruf</TableHead>
                <TableHead className="text-right">K.N</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((r) => (
                <TableRow key={r.no}>
                  <TableCell>{r.no}</TableCell>
                  <TableCell className="whitespace-normal">
                    {r.nameIndonesian ?? r.name}
                    {r.nameIndonesian && <span className="block text-xs text-muted-foreground">{r.name}</span>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{numberText(r.kredit)}</TableCell>
                  <TableCell className="text-right tabular-nums">{numberText(r.angka)}</TableCell>
                  <TableCell>{r.letter}</TableCell>
                  <TableCell className="text-right tabular-nums">{numberText(r.kn)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={2}>TOTAL</TableCell>
                <TableCell className="text-right tabular-nums">{numberText(data.totalKredit)}</TableCell>
                <TableCell colSpan={2} />
                <TableCell className="text-right tabular-nums">{numberText(data.totalKn)}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell colSpan={5}>IPK</TableCell>
                <TableCell className="text-right tabular-nums">{ipkText(data.ipk)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
          {!lulus && <p className="text-sm text-muted-foreground">IPK sementara, dari nilai yang sudah ada</p>}
          {missing && <p className="text-sm text-muted-foreground">{missing}</p>}
          {failed && <p className="text-sm text-muted-foreground">{failed}</p>}
          {notTaken && <p className="text-sm text-amber-700 dark:text-amber-400">{notTaken}</p>}
        </>
      )}
    </section>
  )
}
