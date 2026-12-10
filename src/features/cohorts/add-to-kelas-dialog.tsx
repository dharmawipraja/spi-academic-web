import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'
import type { components } from '@/lib/api/schema'
import { INTAKE_WAVE_LABELS, LEVEL_LABELS, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { refreshStudentViews } from '@/lib/student-views'
import { useDebounced } from '@/lib/use-debounced'

type Kelas = components['schemas']['Cohort']
type Student = components['schemas']['StudentSummary']

/**
 * Tambah mahasiswa ke kelas: students who can sit in it (its jurusan and intake, not Lulus, Keluar or Naik program), those
 * with no kelas first. Showing everyone also offers students of other kelas, whom adding moves here with their mata kuliah.
 * Several can be ticked; each is saved as Ubah kelas on the student page is, and any the API refuses is named.
 */
export function AddToKelasDialog({ kelas, onClose }: { kelas: Kelas; onClose: () => void }) {
  const qc = useQueryClient()
  const [searchInput, setSearchInput] = useState('')
  const search = useDebounced(searchInput.trim())
  const [all, setAll] = useState(false)
  // Ticked students by id, kept whole: one stays ticked after the switch hides it, and still counts as moving
  const [picked, setPicked] = useState<Map<string, Student>>(new Map())
  // Students who have a kelas move here: staff confirm that first, naming each and the kelas they leave
  const [confirming, setConfirming] = useState(false)

  const query = {
    search: search || undefined,
    jurusan: [kelas.jurusan.code],
    intakeYear: [String(kelas.intakeYear)],
    intakeWave: [kelas.intakeWave],
    status: ['in_house', 'training', 'cuti'] as ('in_house' | 'training' | 'cuti')[],
    kelas: all ? undefined : ['none'],
    sort: 'name' as const,
    pageSize: 100,
  }
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['students', 'kelas-candidates', kelas.id, query],
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/students', { params: { query: { ...query, page } } }))),
    placeholderData: keepPreviousData,
  })
  // Students who can be added first; this kelas's own members last, shown so staff see who is already in
  const rows = [...(data?.items ?? [])].sort((a, b) => Number(a.cohort?.id === kelas.id) - Number(b.cohort?.id === kelas.id))
  const toggle = (s: Student) => setPicked((p) => { const next = new Map(p); if (!next.delete(s.id)) next.set(s.id, s); return next })
  // Ticked students from another kelas: adding moves them, so the footer says so and staff confirm it
  const moving = [...picked.values()].filter((s) => s.cohort)

  const add = useMutation({
    mutationFn: async (ids: string[]) => {
      const failed: string[] = []
      // One at a time: each save locks the student and both kelas, as Ubah kelas does
      for (const id of ids) {
        const s = picked.get(id)
        // Through unwrap, so a proxy 502 with no body or a dropped connection counts as failed, in Bahasa Indonesia
        try {
          unwrap(await api.PATCH('/api/students/{id}', { params: { path: { id } }, body: { cohortId: kelas.id } }))
        } catch (e) {
          failed.push(`${s?.name ?? id}: ${e instanceof Error ? e.message : String(e)}`)
        }
      }
      return { done: ids.length - failed.length, failed }
    },
    onSuccess: async ({ done, failed }) => {
      await Promise.all([refreshStudentViews(qc), qc.invalidateQueries({ queryKey: ['cohorts'] })])
      if (done) toast.success(`${done} mahasiswa masuk kelas ${kelas.name}`)
      if (failed.length) toast.error(`${failed.length} mahasiswa tidak bisa ditambahkan:\n${failed.join('\n')}`, { className: 'whitespace-pre-line' })
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && !add.isPending && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Tambah mahasiswa ke {kelas.name}</DialogTitle>
          <DialogDescription>
            Mahasiswa {kelas.jurusan.code} masuk {kelas.intakeYear} {INTAKE_WAVE_LABELS[kelas.intakeWave]} yang masih kuliah (In house, Magang atau Cuti). D1, D2 dan D3 boleh di kelas yang sama.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Input className="max-w-xs" aria-label="Cari mahasiswa" placeholder="Cari NIM atau nama" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          <div className="flex items-center gap-2">
            <Switch id="semua-mahasiswa" checked={all} onCheckedChange={setAll} />
            <Label htmlFor="semua-mahasiswa">Tampilkan juga yang sudah punya kelas</Label>
          </div>
        </div>
        <ul className="flex max-h-80 flex-col divide-y overflow-y-auto rounded-md border text-sm">
          {rows.map((s) => {
            const here = s.cohort?.id === kelas.id
            return (
              <li key={s.id}>
                <label className={`flex items-center gap-3 p-2 ${here ? 'text-muted-foreground' : 'cursor-pointer hover:bg-muted/50'}`}>
                  <Checkbox checked={here || picked.has(s.id)} disabled={here} onCheckedChange={() => toggle(s)} aria-label={`Pilih ${s.name} (${s.nim})`} />
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{s.name}</span> <span className="font-mono text-xs text-muted-foreground">{s.nim}</span>
                    <span className="block text-xs text-muted-foreground">
                      {LEVEL_LABELS[s.level]} · {STUDENT_STATUS_LABELS[s.status]}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{here ? 'Sudah di kelas ini' : s.cohort ? `Kelas ${s.cohort.name}` : 'Tanpa kelas'}</span>
                </label>
              </li>
            )
          })}
          {(isLoading || rows.length === 0) && (
            <li className="p-3 text-muted-foreground">
              {isLoading ? 'Memuat...' : all ? 'Tidak ada mahasiswa yang cocok.' : 'Semua mahasiswa yang cocok sudah punya kelas. Nyalakan "Tampilkan juga yang sudah punya kelas" untuk memindahkan mahasiswa dari kelas lain.'}
            </li>
          )}
          {isFetching && !isLoading && <li className="sr-only">Memuat...</li>}
        </ul>
        {moving.length > 0 && (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            {moving.length} mahasiswa pindah dari kelas lain; kelas kuliahnya ikut pindah ke {kelas.name}.
          </p>
        )}
        <DialogFooter className="items-center sm:justify-between">
          <span className="text-sm text-muted-foreground">{picked.size} dipilih</span>
          <div className="flex gap-2">
            <Button variant="outline" disabled={add.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button disabled={picked.size === 0 || add.isPending} onClick={() => (moving.length ? setConfirming(true) : add.mutate([...picked.keys()]))}>
              {add.isPending ? 'Menyimpan...' : picked.size ? `Tambahkan ${picked.size} mahasiswa` : 'Tambahkan mahasiswa'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
      {confirming && (
        <ConfirmDialog
          title={`Pindahkan ${moving.length} mahasiswa ke kelas ${kelas.name}?`}
          description={`${moving.map((s) => `${s.name} (dari ${s.cohort!.name})`).join(', ')} keluar dari kelas lamanya dan dari kelas kuliahnya mulai semester yang berjalan; kelas kuliah ${kelas.name} untuk programnya menggantikannya.${picked.size > moving.length ? ` ${picked.size - moving.length} mahasiswa lain yang belum punya kelas ikut ditambahkan.` : ''}`}
          confirmLabel="Ya, pindahkan"
          pending={add.isPending}
          onConfirm={() => add.mutate([...picked.keys()], { onSettled: () => setConfirming(false) })}
          onClose={() => setConfirming(false)}
        />
      )}
    </Dialog>
  )
}
