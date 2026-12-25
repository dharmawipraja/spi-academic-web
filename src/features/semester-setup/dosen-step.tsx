import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { BackArrow } from '@/components/back-arrow'
import { Button } from '@/components/ui/button'
import { api, unwrap } from '@/lib/api/client'
import { dosenClashes } from '@/lib/schedule'
import { editable } from '@/lib/semester-setup'
import { DosenClashes } from '@/features/offerings/clash-warning'
import { useSaveLecturers } from '@/features/offerings/use-save-lecturers'
import { toClashClass } from '@/features/offerings/use-term-offerings'
import { groupBy } from '@/lib/group-by'
import { DosenPicker } from './dosen-picker'
import { useSetupData } from './use-setup-data'

export function DosenStep({ id, kosong, onKosong }: { id: string; kosong: boolean; onKosong: (on: boolean) => void }) {
  const qc = useQueryClient()
  const { term, terms, plan, offerings, isLoading, error } = useSetupData(id)
  const { dosenOf, save } = useSaveLecturers()
  // Rows that were empty when the filter went on stay visible until it is toggled again, so a second dosen can be added
  const [keep, setKeep] = useState<Set<string> | null>(null)
  // Adjusted while rendering (React's pattern for state that follows a prop), guarded so it settles in one pass
  if (!kosong && keep) setKeep(null)
  else if (kosong && !keep && offerings) setKeep(new Set(offerings.filter((o) => !o.cancelled && o.lecturers.length === 0).map((o) => o.id)))
  const fill = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/class-offerings/fill-lecturers', { body: { termId: id } })),
    onSuccess: ({ filled, notFound, several }) => {
      // Why the rest stayed empty: nobody has the mata kuliah on their list, or more than one dosen does
      const left = [notFound > 0 && `${notFound} belum ada dosen aktif dengan mata kuliah ini di daftarnya`, several > 0 && `${several} punya lebih dari satu dosen`].filter(Boolean).join(', ')
      if (filled === 0 && !left) toast.info('Semua kelas kuliah sudah ada dosennya.')
      else if (filled === 0) toast.info(`Belum ada yang bisa diisi: ${left}. Pilih dosennya satu per satu.`)
      else toast.success(`${filled} kelas kuliah diisi.${left ? ` Masih kosong: ${left}; pilih manual.` : ''}`)
      // Pending until the fresh list lands, so a pick (disabled meanwhile) never builds on the rows from before the fill
      return qc.invalidateQueries({ queryKey: ['class-offerings'] })
    },
    onError: (e) => toast.error(e.message),
  })

  if (error) return <p className="text-sm text-destructive">{error.message}</p>
  if (isLoading || !plan || !offerings) return <p className="text-sm text-muted-foreground">Memuat…</p>
  if (!term) return <p className="text-sm text-muted-foreground">Semester tidak ditemukan.</p>

  const canEdit = editable(term, terms)
  const live = offerings.filter((o) => !o.cancelled)
  // Every live class with the dosen as picked on screen, so a pick or Isi dosen otomatis shows its clash in the row
  const termClasses = live.map((o) => toClashClass({ ...o, lecturers: dosenOf(o) }))
  const empty = live.filter((o) => dosenOf(o).length === 0).length
  const shown = kosong ? live.filter((o) => (keep ? keep.has(o.id) : o.lecturers.length === 0)) : live
  const cohorts = groupBy(shown, (o) => o.cohort.id)

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <Link to="/manajemen/semester/$id" params={{ id }} className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline">
          <BackArrow />
          Siapkan Semester {term.name}
        </Link>
        <h1 className="text-xl font-semibold">Pilih dosen</h1>
        <p className="text-sm text-muted-foreground">Pilih siapa yang mengajar tiap kelas kuliah. Tersimpan langsung saat dipilih.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        {canEdit && (
          <>
            <Button variant="outline" disabled={fill.isPending} onClick={() => fill.mutate()}>
              Isi dosen otomatis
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

      {live.length === 0 && <p className="text-sm text-muted-foreground">Belum ada kelas kuliah.</p>}
      {live.length > 0 && shown.length === 0 && <p className="text-sm text-muted-foreground">Semua kelas kuliah sudah ada dosennya.</p>}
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
                      courseId={o.course.id}
                      label={`Dosen ${o.course.name}`}
                      value={dosenOf(o)}
                      disabled={!canEdit || fill.isPending}
                      onChange={(next) => save(o, next)}
                    />
                  </div>
                  <DosenClashes clashes={dosenClashes(termClasses, o.id, dosenOf(o))} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}

      <div className="flex flex-wrap justify-between gap-2">
        <Button asChild variant="outline">
          <Link to="/manajemen/semester/$id" params={{ id }}>
            <BackArrow />
            Kembali ke daftar langkah
          </Link>
        </Button>
        <Button asChild>
          <Link to="/manajemen/semester/$id/jadwal" params={{ id }}>Lanjut: Atur jadwal &amp; ruang</Link>
        </Button>
      </div>
    </div>
  )
}
