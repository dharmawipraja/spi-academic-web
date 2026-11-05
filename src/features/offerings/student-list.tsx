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
              <TableCell>{STUDENT_STATUS_LABELS[s.status]}</TableCell>
              {onRemove && (
                <TableCell className="text-right">
                  <Button variant="outline" size="sm" aria-label={`Hapus ${s.nim}`} onClick={() => onRemove(s.enrollmentId)}>
                    Hapus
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
