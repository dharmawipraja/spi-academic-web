import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { api, unwrap } from '@/lib/api/client'
import { editable } from '@/lib/semester-setup'
import { DosenPicker } from './dosen-picker'
import { useSetupData } from './use-setup-data'

export function DosenStep({ id, kosong, onKosong }: { id: string; kosong: boolean; onKosong: (on: boolean) => void }) {
  const qc = useQueryClient()
  const { term, plan, offerings, isLoading, error } = useSetupData(id)
  const done = () => qc.invalidateQueries({ queryKey: ['class-offerings'] })

  const save = useMutation({
    mutationFn: async (v: { offeringId: string; userIds: string[] }) =>
      unwrap(await api.PUT('/api/class-offerings/{id}/lecturers', { params: { path: { id: v.offeringId } }, body: { userIds: v.userIds } })),
    onSuccess: done,
    onError: (e) => toast.error(e.message),
  })
  const fill = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/class-offerings/fill-lecturers', { body: { termId: id } })),
    onSuccess: ({ filled, notFound }) => {
      done()
      toast.success(`${filled} mata kuliah diisi.${notFound > 0 ? ` ${notFound} belum pernah diajar sebelumnya, pilih manual.` : ''}`)
    },
    onError: (e) => toast.error(e.message),
  })

  if (error) return <p className="text-sm text-destructive">{error.message}</p>
  if (isLoading || !plan || !offerings) return <p className="text-sm text-muted-foreground">Memuat…</p>
  if (!term) return <p className="text-sm text-muted-foreground">Semester tidak ditemukan.</p>

  const canEdit = editable(term)
  const live = offerings.filter((o) => !o.cancelled)
  const empty = live.filter((o) => o.lecturers.length === 0).length
  const shown = kosong ? live.filter((o) => o.lecturers.length === 0) : live
  const cohorts = new Map<string, typeof live>()
  for (const o of shown) cohorts.set(o.cohort.id, [...(cohorts.get(o.cohort.id) ?? []), o])

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <Link to="/manajemen/semester/$id" params={{ id }} className="text-xs text-muted-foreground underline-offset-4 hover:underline">
          Siapkan Semester {term.name}
        </Link>
        <h1 className="text-xl font-semibold">Pilih dosen</h1>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        {canEdit && (
          <>
            <Button variant="outline" disabled={fill.isPending} onClick={() => fill.mutate()}>
              Isi dengan dosen yang terakhir mengajar
            </Button>
            <Button variant={kosong ? 'secondary' : 'outline'} aria-pressed={kosong} onClick={() => onKosong(!kosong)}>
              Tampilkan yang belum ada dosen ({empty})
            </Button>
          </>
        )}
        <span className="text-muted-foreground">
          {live.length - empty} dari {live.length} sudah ada dosen
        </span>
      </div>

      {live.length === 0 && <p className="text-sm text-muted-foreground">Belum ada mata kuliah.</p>}
      {live.length > 0 && shown.length === 0 && <p className="text-sm text-muted-foreground">Semua mata kuliah sudah ada dosennya.</p>}
      {[...cohorts].map(([cohortId, rows]) => {
        const p = plan.find((r) => r.cohort.id === cohortId)
        return (
          <section key={cohortId} className="overflow-hidden rounded-lg border">
            <h2 className="bg-muted/50 px-3 py-2 text-sm font-medium">
              {rows[0].cohort.name}
              {p && <span className="font-normal text-muted-foreground"> · semester ke-{p.proposedSemester} · {p.activeStudents} mahasiswa</span>}
            </h2>
            <ul className="divide-y">
              {rows.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 text-sm">
                  <div className="min-w-48 flex-1">
                    {o.course.code} {o.course.name}
                  </div>
                  <div className="w-16 text-muted-foreground">{o.course.sks} SKS</div>
                  <div className="w-full sm:w-64">
                    <DosenPicker
                      label={`Dosen ${o.course.name}`}
                      value={o.lecturers}
                      disabled={!canEdit || (save.isPending && save.variables?.offeringId === o.id)}
                      onChange={(userIds) => save.mutate({ offeringId: o.id, userIds })}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )
      })}

      <div className="flex flex-wrap justify-between gap-2">
        <Button asChild variant="outline">
          <Link to="/manajemen/semester/$id" params={{ id }}>Kembali ke daftar langkah</Link>
        </Button>
        <Button asChild>
          <Link to="/manajemen/semester/$id/jadwal" params={{ id }}>Lanjut: Atur jadwal &amp; ruang</Link>
        </Button>
      </div>
    </div>
  )
}
