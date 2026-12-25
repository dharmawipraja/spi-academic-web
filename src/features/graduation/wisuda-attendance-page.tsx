import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { BackArrow } from '@/components/back-arrow'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { DataTable } from '@/components/data-table'
import { useRowSort } from '@/hooks/use-row-sort'
import { UnsavedChangesGuard } from '@/components/unsaved-changes'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { ApiError, api, unwrap } from '@/lib/api/client'
import { type AttendanceRow, attendanceCounts, attendanceNote, closeBody, closeSentence, withoutRefused } from '@/lib/graduation'
import { kasirText } from '@/lib/magang'
import { loadError } from '@/lib/query-state'
import { refreshStudentViews } from '@/lib/student-views'

// The whole gelombang (about 200 rows) is one page: Staf Akademik tick who came, then close.
export function WisudaAttendancePage({ roundId }: { roundId: string }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [edited, setEdited] = useState<Set<string>>()
  const [confirming, setConfirming] = useState(false)
  // Students the API refused as Hadir: unticked, and not tickable again on this page
  const [refused, setRefused] = useState<Set<string>>(new Set())

  const rounds = useQuery({ queryKey: ['graduation', 'rounds'], queryFn: async () => unwrap(await api.GET('/api/graduation-rounds')) })
  const round = rounds.data?.rounds.find((r) => r.id === roundId)
  // Never refetched behind the ticks, only when closing finds the page out of date (the ticks are kept in `edited`)
  const sheet = useQuery({
    queryKey: ['graduation', 'attendance', roundId],
    queryFn: async () => unwrap(await api.GET('/api/graduation-rounds/{id}/attendance', { params: { path: { id: roundId } } })),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  })
  const rows = (sheet.data?.rows ?? []).map((r) => (refused.has(r.id) ? { ...r, canAttend: false } : r))
  const ticked = edited ?? new Set(rows.filter((r) => r.preTicked).map((r) => r.id))
  const counts = attendanceCounts(rows, ticked)
  const byWord = (note: AttendanceRow['note']) => rows.filter((r) => !r.canAttend && r.note === note).length
  // NIM and Nama sort; Hadir doesn't, or rows would jump while staff tick them
  const sorted = useRowSort(rows, { nim: (r) => r.nim, name: (r) => r.name })
  const shown = sorted.rows.filter((r) => !q.trim() || `${r.name} ${r.nim}`.toLowerCase().includes(q.trim().toLowerCase()))
  const toggle = (id: string) => {
    const next = new Set(ticked)
    if (!next.delete(id)) next.add(id)
    setEdited(next)
  }

  const close = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/graduation-rounds/{id}/close', { params: { path: { id: roundId } }, body: closeBody(rows, ticked) })),
    onSuccess: (r) => {
      // Leaves the mounted attendance sheet alone, so it never refetches for a closed gelombang
      void refreshStudentViews(qc)
      toast.success(`${round?.name ?? 'Gelombang'} ditutup: ${r.diwisuda} diwisuda, ${r.menunggu} menunggu gelombang wisuda berikutnya, ${r.alumni + r.alumniBatal} menjadi Alumni.`, { duration: 6000, description: kasirText(r.kasirSyncedAt) || undefined })
      void navigate({ to: '/manajemen/wisuda', search: { round: roundId }, ignoreBlocker: true })
    },
    onError: (e) => {
      setConfirming(false)
      if (e instanceof ApiError && e.code === 'HADIR_NOT_ALLOWED') {
        const r = withoutRefused(ticked, e.details)
        setEdited(r.ticked)
        setRefused((prev) => new Set([...prev, ...r.refused]))
      }
      // The page is out of date: load the list as it is now, keeping the ticks staff made. The fresh list says who can be
      // Hadir, so earlier refusals no longer apply.
      if (e instanceof ApiError && e.code === 'KEHADIRAN_BERUBAH') {
        setRefused(new Set())
        void sheet.refetch()
      }
      toast.error(e.message)
    },
  })

  const back = (
    <Button asChild variant="link" size="sm" className="self-start px-0">
      <Link to="/manajemen/wisuda" search={{ round: roundId }} className="inline-flex items-center gap-1">
        <BackArrow />
        Kembali ke {round?.name ?? 'gelombang'}
      </Link>
    </Button>
  )
  // Not when the reload after KEHADIRAN_BERUBAH fails: the ticks stay, and the next try to close reloads again
  const failed = loadError(sheet)
  if (failed)
    return (
      <div className="flex flex-col gap-3">
        {back}
        <p className="text-sm text-destructive" role="alert">
          {failed.message}
        </p>
      </div>
    )
  if (!sheet.data) return <p className="text-sm text-muted-foreground">Memuat...</p>

  const noShows = rows.filter((r) => r.canAttend && !ticked.has(r.id)).map((r) => r.name)
  const alasan = byWord('tidak_ikut')
  return (
    <div className="flex flex-col gap-4">
      {/* Edited ticks are lost by leaving; the preset ones are not an edit */}
      <UnsavedChangesGuard when={!!edited} saving={close.isPending} />
      {back}
      <h1 className="text-xl font-semibold wrap-break-word">Catat kehadiran: {round?.name ?? ''}</h1>
      <p className="text-sm" aria-live="polite">
        <span className="font-medium">Hadir {counts.hadir}</span> · Tidak hadir {counts.tidakHadir} · Tidak ikut {counts.tidakIkut} ({alasan} dengan alasan, {byWord('belum_bayar')} belum bayar, {byWord('belum_lunas')} belum lunas)
      </p>
      {refused.size > 0 && (
        <p className="text-sm text-destructive" role="alert">
          {refused.size} mahasiswa tidak bisa ditandai hadir dan sudah dihapus centangnya. Periksa lagi, lalu simpan.
        </p>
      )}
      <Input className="max-w-xs" aria-label="Cari nama atau NIM" placeholder="Cari nama atau NIM" value={q} onChange={(e) => setQ(e.target.value)} />
      <DataTable
        rows={shown}
        rowKey={(r) => r.id}
        sort={sorted.sort}
        dir={sorted.dir}
        onSort={sorted.sortBy}
        empty={rows.length === 0 ? 'Belum ada mahasiswa di gelombang ini' : 'Tidak ada mahasiswa yang cocok'}
        columns={[
          // The tick means Hadir, not a pick for a bulk action, so it is a column of its own rather than DataTable's selection
          { label: 'Hadir', className: 'w-10', cell: (r) => (r.canAttend ? <Checkbox checked={ticked.has(r.id)} onCheckedChange={() => toggle(r.id)} aria-label={`Hadir: ${r.name}`} /> : <span aria-label="Tidak bisa ditandai hadir">—</span>) },
          { key: 'nim', label: 'NIM', cell: (r) => <span className="font-mono">{r.nim}</span> },
          { key: 'name', label: 'Nama', cell: (r) => r.name },
          {
            label: 'Keterangan',
            className: 'whitespace-normal wrap-break-word',
            cell: (r) => (
              <span className="text-muted-foreground">
                {attendanceNote(r)}
                {refused.has(r.id) ? ' · tidak bisa ditandai hadir' : ''}
              </span>
            ),
          },
        ]}
      />
      <div className="sticky bottom-0 z-20 -mx-1 flex flex-wrap items-center gap-3 border-t bg-background px-1 py-3">
        <Button disabled={close.isPending} onClick={() => setConfirming(true)}>
          Simpan kehadiran dan tutup gelombang
        </Button>
        <span className="text-xs text-muted-foreground">{kasirText(sheet.data.kasirSyncedAt) || 'Data kasir belum pernah dibaca'}</span>
      </div>
      {confirming && (
        <ConfirmDialog
          title="Catat kehadiran dan tutup"
          description={`${closeSentence({ diwisuda: counts.hadir, tidakHadir: noShows, menunggu: counts.tidakHadir + counts.tidakIkut, alumni: sheet.data.alumni, alumniBatal: sheet.data.alumniBatal })} Setelah ditutup, hasil ini hanya bisa diubah satu per satu dengan Koreksi kehadiran.`}
          confirmLabel={`Catat kehadiran dan tutup (${counts.hadir} hadir)`}
          pending={close.isPending}
          onConfirm={() => close.mutate()}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  )
}
