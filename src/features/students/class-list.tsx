import { Empty } from '@/components/detail-sections'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { WeekCalendar } from '@/features/offerings/week-calendar'
import type { components } from '@/lib/api/schema'
import { LEVEL_LABELS, TERM_KIND_LABELS, type Level } from '@/lib/labels'
import { formatSlot } from '@/lib/schedule'
import { AddToClassesButton } from './add-to-classes-button'
import type { Student } from './student-table'

type Classes = components['schemas']['StudentHistory']['classes']

// Same wording as the API's term name, "Ganjil 2026/2027"
const termName = (t: { academicYear: number; kind: 'ganjil' | 'genap' }) => `${TERM_KIND_LABELS[t.kind]} ${t.academicYear}/${t.academicYear + 1}`
const lecturerNames = (c: Classes[number]) => c.lecturers.map((l) => l.name).join(', ')

// Kelas kuliah of the open entry and the earlier ones, by term; a row from another entry is tagged with its program.
// The newest term opens as a week calendar, the way a student reads their timetable; earlier terms are the record.
export function ClassList({ classes, level, student, locked }: { classes: Classes; level: Level; student: Student; locked: boolean }) {
  // Newest term first already; group consecutive rows of one term
  const terms: { name: string; rows: Classes }[] = []
  for (const c of classes) {
    const name = termName(c.term)
    const last = terms[terms.length - 1]
    if (last?.name === name) last.rows.push(c)
    else terms.push({ name, rows: [c] })
  }

  const table = (rows: Classes) => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Mata kuliah</TableHead>
          <TableHead>Dosen</TableHead>
          <TableHead>Jadwal</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((c) => (
          <TableRow key={c.enrollmentId}>
            <TableCell className="whitespace-normal">
              <span className="font-mono text-xs">{c.course.code}</span> {c.course.name}
              {c.level !== level && <span className="ml-2 rounded-full border px-1.5 py-0.5 text-xs">{LEVEL_LABELS[c.level]}</span>}
            </TableCell>
            <TableCell className="whitespace-normal">{c.lecturers.length ? lecturerNames(c) : <Empty />}</TableCell>
            <TableCell>{c.slots.length ? c.slots.map((s) => <div key={`${s.day}${s.startsAt}`}>{formatSlot(s)}</div>) : <Empty />}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )

  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4" aria-labelledby="kelas-kuliah">
      <h2 id="kelas-kuliah" className="font-medium">
        Kelas kuliah
      </h2>
      {terms.length === 0 && <Empty />}
      <AddToClassesButton student={student} locked={locked} />
      {terms.map((t, i) => (
        <div key={t.name} className="flex flex-col gap-1">
          <h3 className="text-sm text-muted-foreground">{t.name}</h3>
          {i === 0 ? (
            <Tabs defaultValue="kalender">
              <TabsList aria-label={`Tampilan kelas kuliah ${t.name}`}>
                <TabsTrigger value="kalender">Kalender</TabsTrigger>
                <TabsTrigger value="daftar">Daftar</TabsTrigger>
              </TabsList>
              <TabsContent value="kalender">
                <WeekCalendar classes={t.rows} />
              </TabsContent>
              <TabsContent value="daftar">{table(t.rows)}</TabsContent>
            </Tabs>
          ) : (
            table(t.rows)
          )}
        </div>
      ))}
    </section>
  )
}
