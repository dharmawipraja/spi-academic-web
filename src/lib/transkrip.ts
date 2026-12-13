export const numberText = (n: number) => String(n).replace('.', ',')

export const ipkText = (ipk: number | null) => (ipk === null ? '-' : ipk.toFixed(2).replace('.', ','))

export const missingText = (missing: number) => (missing > 0 ? `${missing} nilai belum ada, belum dihitung.` : null)

// A 0 is not passed: the API leaves it out of the rows and the IPK, as a missing nilai
export const failedText = (failed: number) => (failed > 0 ? `${failed} nilai tidak lulus (0), belum dihitung.` : null)

// Kurikulum courses of a semester the student never attended here, with no nilai sebelum sistem: in the missing count, and
// named so staff know what to import (SAK-70). The API sends them by semester, then code.
export function notTakenText(courses: { code: string; name: string; semester: number }[]): string | null {
  if (!courses.length) return null
  const bySemester = new Map<number, string[]>()
  for (const c of courses) bySemester.set(c.semester, [...(bySemester.get(c.semester) ?? []), c.code])
  const list = [...bySemester].map(([n, codes]) => `semester ${n} ${codes.join(', ')}`).join('; ')
  return `Belum diambil di sistem dan belum ada nilai sebelum sistemnya: ${list}. Impor nilai sebelum sistemnya.`
}
