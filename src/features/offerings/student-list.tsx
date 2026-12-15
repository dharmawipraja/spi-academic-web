import { SortButton } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { components } from '@/lib/api/schema'
import { STUDENT_STATUS_LABELS } from '@/lib/labels'
import { lulusRow, rowMark, rowStatus } from '@/lib/nilai'
import { sortAria } from '@/lib/sort-rows'
import { useRowSort } from '@/hooks/use-row-sort'

// Read-only when `onRemove` is omitted. `kelas`: the class's kelas name.
export function StudentList({
  students: rows,
  kelas,
  onRemove,
}: {
  students: components['schemas']['ClassOfferingDetail']['students']
  kelas: string
  onRemove?: (enrollmentId: string) => void
}) {
  // A row an earlier program holds for the later one (continuedAs) carries the earlier entry's status and no kelas; the
  // student sits here as the later program, In house in this class's kelas. A left earlier row shows why (rowStatus).
  const students = rows.map((s) => ({ ...s, status: rowStatus(s), cohortName: s.continuedAs ? kelas : s.cohortName, lulus: lulusRow(s) }))
  const sorted = useRowSort(students, { nim: (s) => s.nim, name: (s) => s.name, kelas: (s) => s.cohortName, status: (s) => STUDENT_STATUS_LABELS[s.status] })
  const head = (key: 'nim' | 'name' | 'kelas' | 'status', label: string) => (
    <TableHead aria-sort={sortAria(sorted.sort === key, sorted.dir)}>
      <SortButton label={label} sorted={sorted.sort === key} dir={sorted.dir} onSort={() => sorted.sortBy(key)} />
    </TableHead>
  )
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            {head('nim', 'NIM')}
            {head('name', 'Nama')}
            {head('kelas', 'Kelas')}
            {head('status', 'Status')}
            {onRemove && <TableHead />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.rows.map((s) => {
            const mark = rowMark(s, 'berhenti ikut')
            return (
            <TableRow key={s.enrollmentId}>
              <TableCell>{s.nim}</TableCell>
              <TableCell>{s.name}</TableCell>
              <TableCell>{s.cohortName ?? '-'}</TableCell>
              <TableCell>
                {STUDENT_STATUS_LABELS[s.status]}
                {/* Left In house this semester (magang, Cuti, Keluar): kept on the list, not counted; or the row counts for a later program */}
                {mark && <span className="ml-2 rounded-full border px-1.5 py-0.5 text-xs text-muted-foreground">{mark.text}</span>}
              </TableCell>
              {onRemove && (
                <TableCell className="text-right">
                  {/* A Lulus counted this row: the API refuses taking it off (NILAI_TERKUNCI) */}
                  {s.lulus ? (
                    <span className="text-xs text-muted-foreground">Sudah Lulus</span>
                  ) : (
                    <Button variant="outline" size="sm" aria-label={`Keluarkan ${s.name} (${s.nim})`} onClick={() => onRemove(s.enrollmentId)}>
                      Keluarkan
                    </Button>
                  )}
                </TableCell>
              )}
            </TableRow>
            )
          })}
          {students.length === 0 && (
            <TableRow>
              <TableCell colSpan={onRemove ? 5 : 4} className="text-center text-muted-foreground">
                Belum ada mahasiswa.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}
