import { useQuery } from '@tanstack/react-query'
import { Empty } from '@/components/detail-sections'
import { FieldSeparator } from '@/components/ui/field'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import { formatTanggal } from '@/lib/format'
import { LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS, TERM_KIND_LABELS } from '@/lib/labels'
import { programOriginLabel } from '@/lib/origin'
import type { Student } from './student-table'

// Same wording as the API's term name, "Ganjil 2026/2027"
const termName = (t: { academicYear: number; kind: 'ganjil' | 'genap' }) => `${TERM_KIND_LABELS[t.kind]} ${t.academicYear}/${t.academicYear + 1}`

// Riwayat program and Kelas kuliah of a student record, both from one query. Classes are the viewed entry's and the earlier ones'.
export function ProgramHistory({ student }: { student: Student }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['students', student.id, 'history'],
    queryFn: async () => unwrap(await api.GET('/api/students/{id}/history', { params: { path: { id: student.id } } })),
  })
  if (isLoading) return <p className="p-4 text-sm text-muted-foreground">Memuat riwayat...</p>
  if (isError || !data) return <p className="p-4 text-sm text-destructive">Riwayat program gagal dimuat.</p>

  // Newest term first already; group consecutive rows of one term
  const terms: { name: string; rows: typeof data.classes }[] = []
  for (const c of data.classes) {
    const name = termName(c.term)
    const last = terms[terms.length - 1]
    if (last?.name === name) last.rows.push(c)
    else terms.push({ name, rows: [c] })
  }

  return (
    <div className="flex flex-col gap-6 p-4 pt-0">
      <FieldSeparator />
      <section className="flex flex-col gap-3" aria-labelledby="riwayat-program">
        <h3 id="riwayat-program" className="text-base font-medium">
          Riwayat program
        </h3>
        <ul className="flex flex-col gap-2 text-sm">
          {data.programs.map((p, i) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-medium">{LEVEL_LABELS[p.level]}</span>
              <span title={p.jurusan.name}>{p.jurusan.code}</span>
              <span className="text-muted-foreground">masuk {p.intakeYear}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONES[p.status]}`}>{STUDENT_STATUS_LABELS[p.status]}</span>
              {p.statusSince && <span className="text-muted-foreground">sejak {formatTanggal(p.statusSince)}</span>}
              <span className="text-muted-foreground">· {programOriginLabel(data.programs, i)}</span>
              {p.id === student.id && <span className="rounded-full border px-2 py-0.5 text-xs">Sedang dilihat</span>}
            </li>
          ))}
        </ul>
      </section>
      <FieldSeparator />
      <section className="flex flex-col gap-3" aria-labelledby="kelas-kuliah">
        <h3 id="kelas-kuliah" className="text-base font-medium">
          Kelas kuliah
        </h3>
        {terms.length === 0 && <Empty />}
        {terms.map((t) => (
          <div key={t.name} className="flex flex-col gap-1">
            <h4 className="text-sm text-muted-foreground">{t.name}</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mata kuliah</TableHead>
                  <TableHead>Kelas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {t.rows.map((c) => (
                  <TableRow key={c.enrollmentId}>
                    <TableCell className="whitespace-normal">
                      <span className="font-mono text-xs">{c.course.code}</span> {c.course.name}
                      {c.level !== student.level && <span className="ml-2 rounded-full border px-1.5 py-0.5 text-xs">{LEVEL_LABELS[c.level]}</span>}
                    </TableCell>
                    <TableCell>{c.kelas ?? <Empty />}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ))}
      </section>
    </div>
  )
}
