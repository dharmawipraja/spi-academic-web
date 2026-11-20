import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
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
    // The dialog shows the error itself
    meta: { errorToast: false },
  })
  // Closing mid-run would throw away the per-kelas result, and reopening shows the kelas as not made yet, inviting a second run
  const running = useIsMutating({ mutationKey: GENERATE }) > 0
  return (
    <Dialog open onOpenChange={(open) => !open && !running && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Buat Kelas Kuliah</DialogTitle>
          <DialogDescription>
            {plan.data ? `${plan.data.term.name}${plan.data.term.isActive ? ' (semester aktif)' : ' (belum aktif: kelas kuliah disiapkan lebih dulu)'}` : plan.isLoading ? 'Memuat...' : null}
          </DialogDescription>
        </DialogHeader>
        {plan.isError && <p className="text-sm text-destructive">{plan.error.message}</p>}
        {plan.data && <PlanForm termId={termId} rows={plan.data.items} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

// What a kelas's row means for this run, and whether it is ticked to start with
type Kind = 'ready' | 'grown' | 'complete' | 'magang' | 'no_paket' | 'past_last'
function kindOf(r: PlanRow): Kind {
  if (r.activeStudents === 0 && r.trainingStudents > 0 && !r.generated) return 'magang'
  if (r.proposedSemester > r.maxSemester) return 'past_last'
  if (r.packageCourses === 0) return 'no_paket'
  if (r.generated) return r.existingClasses < r.packageCourses ? 'grown' : 'complete'
  return 'ready'
}
const TICKED: Kind[] = ['ready', 'grown']
// Rows that need a decision first, then the ones skipped and why, then the ones already done
const ORDER: Kind[] = ['ready', 'grown', 'no_paket', 'past_last', 'magang', 'complete']
const LEVEL_NAME = { d1: 'D1', d2: 'D2', d3: 'D3' } as const

function PlanForm({ termId, rows, onClose }: { termId: string; rows: PlanRow[]; onClose: () => void }) {
  const qc = useQueryClient()
  const [checked, setChecked] = useState(() => new Set(rows.filter((r) => TICKED.includes(kindOf(r))).map((r) => r.cohort.id)))
  const [semesters, setSemesters] = useState(() => Object.fromEntries(rows.map((r) => [r.cohort.id, String(r.proposedSemester)])))
  const [result, setResult] = useState<Result | null>(null)

  const badSemester = (r: PlanRow) => {
    const n = Number(semesters[r.cohort.id])
    return !Number.isInteger(n) || n < 1 || n > r.maxSemester
  }
  const picked = rows.filter((r) => checked.has(r.cohort.id))
  const invalid = picked.some(badSemester)
  const kinds = rows.map(kindOf)
  const count = (...k: Kind[]) => kinds.filter((x) => k.includes(x)).length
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
      qc.invalidateQueries({ queryKey: ['cohorts'] })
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
                {r.cohort.name} (semester ke-{r.semester})
              </span>
              {r.skipped ? (
                <span className="text-destructive">{r.skipped}</span>
              ) : (
                <span>
                  {r.offeringsCreated} kelas kuliah dibuat, {r.enrollmentsCreated} kali mahasiswa dimasukkan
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
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-muted-foreground">
          Untuk setiap kelas yang dicentang, kelas kuliah dibuat dari Paket Kurikulum semesternya, dan semua mahasiswa In house kelas itu dimasukkan.
          Menjalankan lagi hanya menambah yang belum ada: kelas kuliah yang dibatalkan dan mahasiswa yang dikeluarkan tidak kembali.
        </p>
        {rows.length > 0 && (
          <p className="font-medium">
            {count('ready', 'grown')} siap dibuat · {count('complete')} sudah lengkap · {count('magang', 'no_paket', 'past_last')} dilewati
          </p>
        )}
      </div>
      <div className="max-h-[55vh] overflow-auto">
        {rows.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Belum ada kelas yang punya mahasiswa In house. Masukkan mahasiswa ke kelasnya di halaman{' '}
            <Link to="/manajemen/mahasiswa" className="underline underline-offset-4">
              Mahasiswa
            </Link>
            .
          </p>
        )}
        <ul className="flex flex-col divide-y">
          {[...rows].sort((a, b) => ORDER.indexOf(kindOf(a)) - ORDER.indexOf(kindOf(b))).map((r) => {
            const id = r.cohort.id
            const kind = kindOf(r)
            const fixed = kind === 'complete' || kind === 'magang'
            return (
              <li key={id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-2 text-sm ${fixed ? 'text-muted-foreground' : ''}`}>
                <Checkbox
                  id={`pick-${id}`}
                  aria-label={`Pilih ${r.cohort.name}`}
                  disabled={fixed}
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
                    {r.activeStudents} mahasiswa In house{r.trainingStudents > 0 && `, ${r.trainingStudents} sedang magang`} · semester berjalan ke-{r.currentSemester}
                  </div>
                  {kind === 'complete' && <div>Sudah lengkap: {r.existingClasses} kelas kuliah semester ini.</div>}
                  {kind === 'magang' && <div>Semua mahasiswanya sedang magang, jadi dilewati semester ini. Semester magang tidak dihitung.</div>}
                  {kind === 'grown' && (
                    <div className="text-amber-700 dark:text-amber-400">
                      Paket Kurikulumnya bertambah {r.packageCourses - r.existingClasses} mata kuliah sejak kelas kuliah dibuat. Bila dicentang, kelas kuliah itu dibuat dan diisi mahasiswa In house kelas ini.
                    </div>
                  )}
                  {kind === 'no_paket' && (
                    <div className="text-amber-700 dark:text-amber-400">
                      Paket Kurikulum {LEVEL_NAME[r.level]} semester ke-{r.proposedSemester} belum diisi. Isi di halaman{' '}
                      <Link to="/manajemen/kurikulum" className="underline underline-offset-4">
                        Paket Kurikulum
                      </Link>
                      , lalu buka lagi dialog ini.
                    </div>
                  )}
                  {kind === 'past_last' && (
                    <div className="text-amber-700 dark:text-amber-400">
                      Sudah lewat semester terakhir {LEVEL_NAME[r.level]} (semester ke-{r.maxSemester}). Biasanya kelas ini sedang magang atau sudah selesai.
                    </div>
                  )}
                </div>
                {!fixed && (
                  <div className="flex flex-col items-end gap-1">
                    <label className="flex items-center gap-2">
                      Semester ke-
                      <Input
                        className="w-16"
                        type="number"
                        min={1}
                        max={r.maxSemester}
                        value={semesters[id]}
                        aria-invalid={checked.has(id) && badSemester(r)}
                        onChange={(e) => setSemesters((s) => ({ ...s, [id]: e.target.value }))}
                      />
                    </label>
                    {checked.has(id) && badSemester(r) && <span className="text-destructive">Isi 1–{r.maxSemester}</span>}
                  </div>
                )}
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
          {generate.isPending ? 'Membuat...' : picked.length ? `Buat untuk ${picked.length} kelas` : 'Buat'}
        </Button>
      </DialogFooter>
    </>
  )
}
