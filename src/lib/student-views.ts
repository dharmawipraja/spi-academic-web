import type { Query, QueryClient } from '@tanstack/react-query'

// Every view that shows something a student change can alter: the student lists and pages, the wisuda lists, a dosen's
// own students, each dosen's `supervising` count, and the kelas kuliah lists with each kelas's `activeStudents`
const VIEWS = new Set(['students', 'graduation', 'supervised-students', 'lecturers', 'class-offerings'])

// The attendance sheet is never refetched behind the ticks (attendance-page.tsx): a refetch would reset what staff marked
const shows = ({ queryKey: [view, part] }: Query) => VIEWS.has(view as string) && !(view === 'graduation' && part === 'attendance')

/**
 * After any change to a student (a save, a magang or wisuda action, an undo, an import, a gelombang edit): marks every
 * view that shows student data stale, and resolves once the ones on screen have refetched. Views not on screen only
 * refetch when opened, so refreshing all of them costs nothing and no change has to know which it touched.
 * `gone`: a program entry the change deleted; its queries are dropped instead of refetched, which would answer 404.
 */
export async function refreshStudentViews(qc: QueryClient, gone?: string): Promise<void> {
  if (gone) qc.removeQueries({ queryKey: ['students', gone] })
  await qc.invalidateQueries({ predicate: shows })
}
