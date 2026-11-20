import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, unwrap } from '@/lib/api/client'
import { UnsavedChangesGuard } from '@/components/unsaved-changes'
import { DAY_LABELS, slotTimeError, weekError } from '@/lib/schedule'

type Row = { day: number; startsAt: string; endsAt: string; room: string }

const MAX_SLOTS = 14

export function SlotsEditor({ offeringId, initial }: { offeringId: string; initial: { day: number; startsAt: string; endsAt: string; room: string | null }[] }) {
  const qc = useQueryClient()
  const [saved, setSaved] = useState<Row[]>(() => initial.map((s) => ({ ...s, room: s.room ?? '' })))
  const [rows, setRows] = useState<Row[]>(saved)
  const dirty = JSON.stringify(rows) !== JSON.stringify(saved)
  const patch = (i: number, p: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)))

  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.PUT('/api/class-offerings/{id}/slots', {
          params: { path: { id: offeringId } },
          body: { slots: rows.map((r) => ({ ...r, room: r.room.trim() || null })) },
        }),
      ),
    onSuccess: () => {
      setSaved(rows)
      toast.success('Jadwal disimpan')
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
    },
    onError: (e) => toast.error(e.message),
  })
  const week = weekError(rows)
  const invalid = rows.some((r) => !r.startsAt || !r.endsAt || slotTimeError(r)) || !!week

  return (
    <section className="flex flex-col gap-2">
      <UnsavedChangesGuard when={dirty} />
      <h2 className="font-medium">
        Jadwal{dirty && <span className="ml-2 text-sm font-normal text-amber-700 dark:text-amber-400">Belum disimpan</span>}
      </h2>
      {rows.length === 0 && <span className="text-sm text-muted-foreground">Belum ada jadwal.</span>}
      {rows.map((r, i) => {
        const error = slotTimeError(r)
        return (
          <div key={i} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Select value={String(r.day)} onValueChange={(v) => patch(i, { day: Number(v) })}>
                <SelectTrigger className="w-32" aria-label={`Hari jadwal ${i + 1}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(DAY_LABELS).map(([d, label]) => (
                    <SelectItem key={d} value={d}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="time" className="w-32" aria-label={`Jam mulai jadwal ${i + 1}`} aria-invalid={!!error} value={r.startsAt} onChange={(e) => patch(i, { startsAt: e.target.value })} />
              <Input type="time" className="w-32" aria-label={`Jam selesai jadwal ${i + 1}`} aria-invalid={!!error} value={r.endsAt} onChange={(e) => patch(i, { endsAt: e.target.value })} />
              <Input className="w-40" aria-label={`Ruang jadwal ${i + 1}`} placeholder="Ruang" value={r.room} onChange={(e) => patch(i, { room: e.target.value })} />
              <Button variant="outline" size="sm" aria-label={`Hapus jadwal ${i + 1}${r.startsAt ? ` (${DAY_LABELS[r.day]} ${r.startsAt})` : ''}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                Hapus
              </Button>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        )
      })}
      {week && <p className="text-sm text-destructive">{week}</p>}
      {rows.length >= MAX_SLOTS && <p className="text-sm text-muted-foreground">Paling banyak {MAX_SLOTS} jadwal per kelas kuliah.</p>}
      <div className="flex gap-2">
        <Button variant="outline" disabled={rows.length >= MAX_SLOTS} onClick={() => setRows([...rows, { day: 1, startsAt: '', endsAt: '', room: '' }])}>
          Tambah jadwal
        </Button>
        <Button disabled={!dirty || invalid || save.isPending} onClick={() => save.mutate()}>
          Simpan
        </Button>
      </div>
    </section>
  )
}
