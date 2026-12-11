import { Link } from '@tanstack/react-router'
import { Empty } from '@/components/detail-sections'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { WeekCalendar } from '@/features/offerings/week-calendar'
import type { components } from '@/lib/api/schema'
import { LEVEL_LABELS, TERM_KIND_LABELS, type Level } from '@/lib/labels'
import { formatSlot } from '@/lib/schedule'
import { useCanChange } from '@/hooks/use-can-change'

type Classes = components['schemas']['StudentHistory']['classes']

// Same wording as the API's term name, "Ganjil 2026/2027"
const termName = (t: Pick<components['schemas']['Term'], 'academicYear' | 'kind'>) => `${TERM_KIND_LABELS[t.kind]} ${t.academicYear}/${t.academicYear + 1}`
const lecturerNames = (c: Classes[number]) => c.lecturers.map((l) => l.name).join(', ')

// Mata kuliah of the open entry and the earlier ones, by term; a row from another entry is tagged with its program.
// The newest started term opens as a week calendar, the way a student reads their timetable; earlier terms are tables.
// Classes made ahead for a term that hasn't started stay folded away, so they aren't read as this semester's.
// missing: courses of the student's own kurikulum their kelas has no class for this term (not run yet this term, or a
// kelas mixes programs and one joined after the run)
export function ClassList({ classes, level, missing = 0 }: { classes: Classes; level: Level; missing?: number }) {
  const canEdit = useCanChange()
  // Newest term first already; group consecutive rows of one term
  const terms: { name: string; started: boolean; rows: Classes }[] = []
  for (const c of classes) {
    const name = termName(c.term)
    const last = terms[terms.length - 1]
    if (last?.name === name) last.rows.push(c)
    else terms.push({ name, started: c.term.started, rows: [c] })
  }
  const upcoming = terms.filter((t) => !t.started)
  const started = terms.filter((t) => t.started)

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
              {/* Left In house mid-term (Cuti, magang, Lanjut into another kelas): still on the class's list, not attended */}
              {c.left && <span className="ml-2 rounded-full border px-1.5 py-0.5 text-xs text-muted-foreground">berhenti ikut</span>}
            </TableCell>
            <TableCell className="whitespace-normal">{c.lecturers.length ? lecturerNames(c) : <Empty />}</TableCell>
            <TableCell>{c.slots.length ? c.slots.map((s) => <div key={`${s.day}${s.startsAt}`}>{formatSlot(s)}</div>) : <Empty />}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )

  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4" aria-labelledby="mata-kuliah">
      <h2 id="mata-kuliah" className="font-medium">
        Kelas kuliah
      </h2>
      {missing > 0 && (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          {missing} mata kuliah {LEVEL_LABELS[level]} semester ini belum punya kelas kuliah di kelasnya, jadi mahasiswa ini belum masuk ke sana.
          {canEdit && (
            <>
              {' '}Tambahkan lewat <Link to="/manajemen/semester" className="underline underline-offset-4">Siapkan semester</Link>, langkah Buat kelas kuliah.
            </>
          )}
        </p>
      )}
      {terms.length === 0 && <Empty />}
      {upcoming.length > 0 && (
        <details className="rounded-md border p-3 text-sm">
          <summary className="cursor-pointer">
            Semester belum dimulai: {upcoming.map((t) => `${t.name} (${t.rows.length} mata kuliah)`).join(', ')}
          </summary>
          {upcoming.map((t) => (
            <div key={t.name} className="mt-2 flex flex-col gap-1">
              <h3 className="text-sm text-muted-foreground">{t.name}</h3>
              {table(t.rows)}
            </div>
          ))}
        </details>
      )}
      {started.map((t, i) => (
        <div key={t.name} className="flex flex-col gap-1">
          <h3 className="text-sm text-muted-foreground">{t.name}</h3>
          {i === 0 ? (
            <Tabs defaultValue="kalender">
              <TabsList aria-label={`Tampilan kelas kuliah ${t.name}`}>
                <TabsTrigger value="kalender">Kalender</TabsTrigger>
                <TabsTrigger value="daftar">Daftar</TabsTrigger>
              </TabsList>
              <TabsContent value="kalender">
                {/* Only the classes the student still attends; the ones left are in Daftar, marked */}
                {t.rows.some((c) => !c.left)
                  ? <WeekCalendar classes={t.rows.filter((c) => !c.left)} describe={(c) => ({ title: `${c.course.code} ${c.course.name}`, subtitle: lecturerNames(c) })} />
                  : <p className="text-sm text-muted-foreground">Tidak ada kelas kuliah yang masih diikuti semester ini.</p>}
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
