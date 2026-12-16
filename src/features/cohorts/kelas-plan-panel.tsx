import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { KelasPlan } from '@/lib/kelas-plan'
import type { useGenerateClasses } from './use-kelas-data'

/**
 * The lines above the kelas's classes, as kelasPlan reads them: start the term first, the intake starts later, Buat kelas
 * kuliah with its semester picker, why there are no classes, and the kurikulum's new mata kuliah.
 */
export function KelasPlanPanel({
  plan,
  termId,
  generate,
  onPick,
  onAsk,
}: {
  plan: KelasPlan
  termId: string
  generate: ReturnType<typeof useGenerateClasses>
  onPick: (semester: string) => void
  onAsk: () => void
}) {
  const { run, noClasses, missing } = plan
  return (
    <>
      {plan.startTermFirst ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border p-3 text-sm">
          <p className="flex-1">Belum ada semester yang berjalan. Mulai semester ini dulu, lalu buat kelas kuliahnya.</p>
          <Button asChild variant="outline" size="sm">
            <Link to="/manajemen/semester/$id" params={{ id: termId }}>
              Ke halaman Siapkan
            </Link>
          </Button>
        </div>
      ) : null}
      {plan.beforeIntake && <p className="text-sm text-muted-foreground">{plan.beforeIntake}</p>}
      {run && (
        <div className="flex flex-wrap items-center gap-2">
          {run.semesters && (
            <Select value={String(plan.picked)} onValueChange={onPick}>
              <SelectTrigger className="h-9 w-32" aria-label="Semester kelas kuliah">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {run.semesters.map((n) => <SelectItem key={n} value={String(n)}>Semester {n}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Button disabled={!run.canRun || generate.isPending} onClick={() => (run.asks ? onAsk() : generate.mutate(run.proposed))}>
            Buat kelas kuliah dari kurikulum
          </Button>
          {run.sameSemester && (
            <span className="text-sm text-amber-700 dark:text-amber-400">Semua kelas kuliahnya dibatalkan. Pilih semester lain untuk membuat yang baru, atau Pulihkan kelas kuliahnya.</span>
          )}
          {run.intakeNote && <span className="text-sm text-amber-700 dark:text-amber-400">{run.intakeNote}</span>}
        </div>
      )}
      {/* Why there is no Buat mata kuliah (or it can't run): the button alone would leave staff guessing */}
      {noClasses && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/40 p-3 text-sm">
          <span className="flex-1">{noClasses.reason}</span>
          {noClasses.fill && (
            <Button asChild size="sm" variant="outline">
              <Link to="/manajemen/kurikulum" search={{ jurusanId: noClasses.fill.jurusanId, level: noClasses.fill.level }} hash={`semester-${noClasses.fill.semester}`}>
                Isi kurikulumnya
              </Link>
            </Button>
          )}
        </div>
      )}
      {missing && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/40 p-3 text-sm">
          <span>{missing.count} mata kuliah kurikulum belum punya kelas kuliah di kelas ini.</span>
          <Button size="sm" disabled={generate.isPending} onClick={() => generate.mutate(missing.semester)}>
            Tambahkan yang baru
          </Button>
        </div>
      )}
    </>
  )
}
