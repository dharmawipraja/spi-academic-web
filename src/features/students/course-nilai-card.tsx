import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Empty } from '@/components/detail-sections'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { api, unwrap } from '@/lib/api/client'
import { LEVEL_LABELS, type Level } from '@/lib/labels'
import { finalText, repeatedIds, scoreText } from '@/lib/nilai'
import { refreshStudentViews } from '@/lib/student-views'

/**
 * Nilai mata kuliah of the student, one block per semester; a replaced attempt stays as a muted row marked "diulang"; a newer
 * row with no nilai after a pass, which the API does not count, is marked "sudah lulus sebelumnya".
 * Every program of the student is listed, so a row of a program other than the one viewed (`level`) is tagged, as in ClassList.
 * "Sebelum sistem" lists the nilai from before the system, as the API sends them (a course can show twice when two program
 * entries of the chain each have one); Staf Akademik (`canEdit`, not once Lulus) can delete one, after a confirm.
 */
export function CourseNilaiCard({ profileId, level, canEdit }: { profileId: string; level: Level; canEdit: boolean }) {
  const qc = useQueryClient()
  const [deleting, setDeleting] = useState<{ id: string; label: string; used: boolean } | null>(null)
  const prior = useQuery({
    queryKey: ['students', profileId, 'prior-grades'],
    queryFn: async () => unwrap(await api.GET('/api/students/{id}/prior-grades', { params: { path: { id: profileId } } })),
  })
  const remove = useMutation({
    mutationFn: async (gradeId: string) => unwrap(await api.DELETE('/api/students/{id}/prior-grades/{gradeId}', { params: { path: { id: profileId, gradeId } } })),
    // NILAI_TERKUNCI and the rest: the API's own message
    onError: (e) => toast.error(e.message),
    onSettled: () => {
      setDeleting(null)
      return refreshStudentViews(qc)
    },
  })
  const priorItems = prior.data?.items ?? []
  const { data, isError } = useQuery({
    queryKey: ['students', profileId, 'course-nilai'],
    queryFn: async () => unwrap(await api.GET('/api/students/{id}/course-nilai', { params: { path: { id: profileId } } })),
  })
  const marks = data ? repeatedIds(data.terms) : new Map<string, string>()
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4" aria-labelledby="nilai-mata-kuliah">
      <h2 id="nilai-mata-kuliah" className="font-medium">Nilai mata kuliah</h2>
      {isError && <p className="text-sm text-destructive">Nilai mata kuliah gagal dimuat.</p>}
      {data?.terms.length === 0 && priorItems.length === 0 && <Empty />}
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
      {priorItems.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm text-muted-foreground">Sebelum sistem</h3>
          <ul className="divide-y rounded-md border text-sm">
            {priorItems.map((p) => (
              <li key={p.id} className={`flex items-baseline justify-between gap-3 px-3 py-2 ${p.used ? '' : 'text-muted-foreground'}`}>
                <span className="min-w-0 wrap-break-word">
                  <span className="font-mono text-xs">{p.code}</span> {p.nameIndonesian ?? p.name}
                  <span className="text-muted-foreground"> · {p.sks} SKS · semester ke-{p.semester}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 tabular-nums">
                  {/* A graded class row of the course, or a nearer entry's own row, is what the transkrip prints (SAK-51) */}
                  {!p.used && <span className="rounded-full border px-1.5 py-0.5 text-xs" title="Transkrip memakai nilai lain untuk mata kuliah ini">tidak di transkrip</span>}
                  <span className={p.used ? 'font-medium' : 'line-through'}>{scoreText(p.score)}</span>
                  {/* A Lulus entry locks it: Hapus would be refused (NILAI_TERKUNCI) */}
                  {canEdit && !p.locked && (
                    <Button variant="ghost" size="sm" onClick={() => setDeleting({ id: p.id, label: `${p.code} ${p.nameIndonesian ?? p.name}`, used: p.used })}>
                      Hapus
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {deleting && (
        <AlertDialog open onOpenChange={(open) => !open && setDeleting(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Hapus nilai sebelum sistem?</AlertDialogTitle>
              <AlertDialogDescription>
                {deleting.used
                  ? `Nilai ${deleting.label} dihapus dari transkrip. Nilainya bisa dimasukkan lagi lewat impor.`
                  : `Nilai ${deleting.label} tidak dipakai di transkrip, jadi transkrip tidak berubah. Nilainya bisa dimasukkan lagi lewat impor.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Batal</AlertDialogCancel>
              <AlertDialogAction
                disabled={remove.isPending}
                onClick={(e) => {
                  e.preventDefault()
                  remove.mutate(deleting.id)
                }}
              >
                Hapus
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </section>
  )
}
