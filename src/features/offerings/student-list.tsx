import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { components } from '@/lib/api/schema'
import { STUDENT_STATUS_LABELS } from '@/lib/labels'

// Read-only when `onRemove` is omitted.
export function StudentList({
  students,
  onRemove,
}: {
  students: components['schemas']['ClassOfferingDetail']['students']
  onRemove?: (enrollmentId: string) => void
}) {
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>NIM</TableHead>
            <TableHead>Nama</TableHead>
            <TableHead>Kelas</TableHead>
            <TableHead>Status</TableHead>
            {onRemove && <TableHead />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {students.map((s) => (
            <TableRow key={s.enrollmentId}>
              <TableCell>{s.nim}</TableCell>
              <TableCell>{s.name}</TableCell>
              <TableCell>{s.cohortName ?? '-'}</TableCell>
              <TableCell>
                {STUDENT_STATUS_LABELS[s.status]}
                {/* Left In house this semester (magang, Cuti, Keluar): kept on the list, not counted */}
                {s.left && <span className="ml-2 rounded-full border px-1.5 py-0.5 text-xs text-muted-foreground">berhenti ikut</span>}
              </TableCell>
              {onRemove && (
                <TableCell className="text-right">
                  <Button variant="outline" size="sm" aria-label={`Keluarkan ${s.name} (${s.nim})`} onClick={() => onRemove(s.enrollmentId)}>
                    Keluarkan
                  </Button>
                </TableCell>
              )}
            </TableRow>
          ))}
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
