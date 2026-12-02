import { useQuery } from '@tanstack/react-query'
import { Empty } from '@/components/detail-sections'
import { api, unwrap } from '@/lib/api/client'
import { LEVEL_LABELS, type Level } from '@/lib/labels'
import { finalText, repeatedIds } from '@/lib/nilai'

/**
 * Nilai mata kuliah of the student, one block per semester; a replaced attempt stays as a muted row marked "diulang"; a newer
 * row with no nilai after a pass, which the API does not count, is marked "sudah lulus sebelumnya".
 * Every program of the student is listed, so a row of a program other than the one viewed (`level`) is tagged, as in ClassList.
 */
export function CourseNilaiCard({ profileId, level }: { profileId: string; level: Level }) {
  const { data, isError } = useQuery({
    queryKey: ['students', profileId, 'course-nilai'],
    queryFn: async () => unwrap(await api.GET('/api/students/{id}/course-nilai', { params: { path: { id: profileId } } })),
  })
  const marks = data ? repeatedIds(data.terms) : new Map<string, string>()
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4" aria-labelledby="nilai-mata-kuliah">
      <h2 id="nilai-mata-kuliah" className="font-medium">Nilai mata kuliah</h2>
      {isError && <p className="text-sm text-destructive">Nilai mata kuliah gagal dimuat.</p>}
      {data?.terms.length === 0 && <Empty />}
      {/* Newest semester first */}
      {data?.terms.toReversed().map((t) => (
        <div key={t.termId} className="flex flex-col gap-1">
          <h3 className="text-sm text-muted-foreground">{t.name} · semester ke-{t.semester}</h3>
          <ul className="divide-y rounded-md border text-sm">
            {t.courses.map((c) => {
              const mark = marks.get(c.enrollmentId)
              const again = mark !== undefined
              return (
                <li key={c.enrollmentId} className={`flex items-baseline justify-between gap-3 px-3 py-2 ${again ? 'text-muted-foreground' : ''}`}>
                  <span className="min-w-0 wrap-break-word">
                    <span className="font-mono text-xs">{c.code}</span> {c.name}
                    <span className="text-muted-foreground"> · {c.sks} SKS</span>
                    {c.level !== level && <span className="ml-2 rounded-full border px-1.5 py-0.5 text-xs">{LEVEL_LABELS[c.level]}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 tabular-nums">
                    {again && <span className="rounded-full border px-1.5 py-0.5 text-xs">{mark}</span>}
                    <span className={again ? 'line-through' : c.final === null ? 'text-muted-foreground' : 'font-medium'}>{finalText(c.final)}</span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </section>
  )
}
