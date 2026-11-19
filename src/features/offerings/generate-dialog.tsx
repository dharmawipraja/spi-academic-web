import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

type PlanRow = components['schemas']['ClassPlanRow']
type Result = components['schemas']['GenerateClassesResult']['items']
// The run's key, so the dialog around the form knows a run is under way
const GENERATE = ['class-offerings', 'generate'] as const

export function GenerateDialog({ termId, onClose }: { termId: string; onClose: () => void }) {
  const plan = useQuery({
    queryKey: ['class-offerings', 'plan', termId],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/plan', { params: { query: { termId } } })),
    gcTime: 0,
  })
  // Closing mid-run would throw away the per-kelas result, and reopening shows the kelas as not made yet, inviting a second run
  const running = useIsMutating({ mutationKey: GENERATE }) > 0
  return (
    <Dialog open onOpenChange={(open) => !open && !running && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Buat Kelas Kuliah</DialogTitle>
          <DialogDescription>{plan.data ? plan.data.term.name : plan.isLoading ? 'Memuat...' : null}</DialogDescription>
        </DialogHeader>
        {plan.isError && <p className="text-sm text-destructive">{plan.error.message}</p>}
        {plan.data && <PlanForm termId={termId} rows={plan.data.items} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

const incomplete = (r: PlanRow) => r.generated && r.existingClasses < r.packageCourses

function PlanForm({ termId, rows, onClose }: { termId: string; rows: PlanRow[]; onClose: () => void }) {
  const qc = useQueryClient()
  // A kelas that already has classes but fewer than its paket is left unticked: a run would make the rest again, a class staff deleted included
  const [checked, setChecked] = useState(() => new Set(rows.filter((r) => r.proposedSemester <= r.maxSemester && r.packageCourses > 0 && !incomplete(r)).map((r) => r.cohort.id)))
  const [semesters, setSemesters] = useState(() => Object.fromEntries(rows.map((r) => [r.cohort.id, String(r.proposedSemester)])))
  const [result, setResult] = useState<Result | null>(null)

  const picked = rows.filter((r) => checked.has(r.cohort.id))
  const invalid = picked.some((r) => {
    const n = Number(semesters[r.cohort.id])
    return !Number.isInteger(n) || n < 1 || n > r.maxSemester
  })
  const generate = useMutation({
    mutationKey: GENERATE,
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/class-offerings/generate', {
          body: { termId, cohorts: picked.map((r) => ({ cohortId: r.cohort.id, semester: Number(semesters[r.cohort.id]) })) },
        }),
      ),
    onSuccess: (r) => {
      setResult(r.items)
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
    },
    onError: (e) => toast.error(e.message),
  })

  if (result)
    return (
      <>
        <ul className="flex flex-col gap-2 text-sm">
          {result.map((r) => (
            <li key={r.cohort.id} className="flex flex-wrap justify-between gap-2">
              <span className="font-medium">
                {r.cohort.name} (Semester {r.semester})
              </span>
              {r.skipped ? (
                <span className="text-destructive">{r.skipped}</span>
              ) : (
                <span>
                  {r.offeringsCreated} kelas kuliah, {r.enrollmentsCreated} baris KRS
                </span>
              )}
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button onClick={onClose}>Tutup</Button>
        </DialogFooter>
      </>
    )

  return (
    <>
      <div className="max-h-[60vh] overflow-auto">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">Belum ada kelas aktif.</p>}
        <ul className="flex flex-col divide-y">
          {rows.map((r) => {
            const id = r.cohort.id
            return (
              <li key={id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-sm">
                <Checkbox
                  id={`pick-${id}`}
                  aria-label={`Pilih ${r.cohort.name}`}
                  checked={checked.has(id)}
                  onCheckedChange={(v) =>
                    setChecked((s) => {
                      const next = new Set(s)
                      if (v) next.add(id)
                      else next.delete(id)
                      return next
                    })
                  }
                />
                <div className="min-w-32 flex-1">
                  <div className="font-medium">{r.cohort.name}</div>
                  <div className="text-muted-foreground">
                    {r.activeStudents} mahasiswa In house, {r.packageCourses} mata kuliah
                    {r.generated && ` · Sudah dibuat: ${r.existingClasses} kelas kuliah`}
                  </div>
                  {incomplete(r) && (
                    <div className="text-amber-700 dark:text-amber-400">
                      {r.packageCourses - r.existingClasses} kelas kuliah belum ada. Bila dicentang, kelas itu dibuat lagi, termasuk yang pernah dihapus, dan diisi mahasiswa In house anggota kelas ini sekarang.
                    </div>
                  )}
                </div>
                <div className="text-muted-foreground">Semester sekarang {r.currentSemester}</div>
                <label className="flex items-center gap-2">
                  Semester
                  <Input
                    className="w-16"
                    type="number"
                    min={1}
                    max={r.maxSemester}
                    value={semesters[id]}
                    onChange={(e) => setSemesters((s) => ({ ...s, [id]: e.target.value }))}
                  />
                </label>
              </li>
            )
          })}
        </ul>
      </div>
      <DialogFooter>
        <Button variant="outline" disabled={generate.isPending} onClick={onClose}>
          Batal
        </Button>
        <Button disabled={picked.length === 0 || invalid || generate.isPending} onClick={() => generate.mutate()}>
          {generate.isPending ? 'Membuat...' : 'Buat'}
        </Button>
      </DialogFooter>
    </>
  )
}
