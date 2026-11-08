import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useLecturers } from '@/features/master/lookups'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

type Target = components['schemas']['BulkPlacementBody']['target']
type Dosen = { id: string; name: string }
// What the picked students have now; undefined means they differ (or aren't all loaded), so the field starts blank
export type Current = { ojtPlace?: string | null; supervisor?: Dosen | null }

const NO_SUPERVISOR = 'none'
const MIXED = ''

/**
 * Sets the tempat OJT, and for Staf Akademik the dosen pembimbing, of one student or many.
 * Only a field the user touched is sent, so in a bulk edit the other one keeps each student's own value.
 * A dosen (`pickSupervisor` off) can only target their own students by id.
 * `startTraining` (In house students): both fields are required and sent, and the students become Training.
 */
export function PlacementDialog({
  target,
  count,
  name,
  current,
  pickSupervisor,
  startTraining = false,
  onDone,
  onClose,
}: {
  target: Target
  count: number
  // The student's name when there is one
  name?: string
  current: Current
  pickSupervisor: boolean
  startTraining?: boolean
  onDone: () => void
  onClose: () => void
}) {
  const qc = useQueryClient()
  const lecturers = useLecturers(pickSupervisor)
  const startOjt = current.ojtPlace ?? ''
  const startSupervisor = current.supervisor === undefined ? MIXED : (current.supervisor?.id ?? NO_SUPERVISOR)
  const [ojtPlace, setOjtPlace] = useState(startOjt)
  const [supervisor, setSupervisor] = useState(startSupervisor)
  const ojtChanged = ojtPlace.trim() !== startOjt
  const supervisorChanged = supervisor !== startSupervisor
  const bulk = count > 1
  const canSave = startTraining ? !!ojtPlace.trim() && supervisor !== MIXED && supervisor !== NO_SUPERVISOR : ojtChanged || supervisorChanged

  // An inactive pembimbing is no longer in the list, so keep the current one as an option
  const options: Dosen[] = [...(lecturers.data?.items ?? [])]
  if (current.supervisor && !options.some((l) => l.id === current.supervisor!.id)) options.push(current.supervisor)

  const save = useMutation({
    mutationFn: async () => {
      const ojt = ojtPlace.trim() || null
      if (!pickSupervisor) {
        const ids = 'ids' in target ? target.ids : []
        return unwrap(await api.POST('/api/me/supervised-students/bulk-placement', { body: { ids, ojtPlace: ojt } }))
      }
      const body: components['schemas']['BulkPlacementBody'] = { target }
      if (startTraining) Object.assign(body, { ojtPlace: ojt, supervisorId: supervisor, startTraining })
      else {
        if (ojtChanged) body.ojtPlace = ojt
        if (supervisorChanged) body.supervisorId = supervisor === NO_SUPERVISOR ? null : supervisor
      }
      return unwrap(await api.POST('/api/students/bulk-placement', { body }))
    },
    onSuccess: ({ changed }) => {
      toast.success(!changed ? 'Tidak ada yang berubah' : startTraining ? `${changed} mahasiswa mulai magang` : `${changed} mahasiswa diperbarui`)
      qc.invalidateQueries({ queryKey: ['students'] })
      qc.invalidateQueries({ queryKey: ['supervised-students'] })
      onDone()
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{startTraining ? 'Mulai magang' : pickSupervisor ? 'Atur penempatan magang' : 'Atur tempat OJT'}</DialogTitle>
            <DialogDescription>{name ?? `${count} mahasiswa dipilih`}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="ojtPlace">Tempat OJT</FieldLabel>
              <Input
                id="ojtPlace"
                maxLength={200}
                autoComplete="off"
                required={startTraining}
                placeholder={current.ojtPlace === undefined && !startTraining ? 'Beragam, biarkan kosong agar tidak diubah' : 'Contoh: Hotel Mulia Bali'}
                value={ojtPlace}
                onChange={(e) => setOjtPlace(e.target.value)}
              />
            </Field>
            {pickSupervisor && (
              <Field>
                <FieldLabel htmlFor="supervisor">Dosen pembimbing</FieldLabel>
                <Select value={supervisor} onValueChange={setSupervisor}>
                  <SelectTrigger id="supervisor">
                    <SelectValue placeholder={startTraining ? 'Pilih dosen' : 'Beragam, tidak diubah'} />
                  </SelectTrigger>
                  <SelectContent>
                    {!startTraining && <SelectItem value={NO_SUPERVISOR}>Belum ada</SelectItem>}
                    {options.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            {startTraining ? (
              <FieldDescription>Status {bulk ? 'mahasiswa ini' : 'mahasiswa'} akan berubah dari In house menjadi Training.</FieldDescription>
            ) : (
              bulk && pickSupervisor && <FieldDescription>Kolom yang tidak diubah tetap seperti sekarang untuk tiap mahasiswa.</FieldDescription>
            )}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={!canSave || save.isPending}>
              {startTraining ? (bulk ? `Mulai magang untuk ${count} mahasiswa` : 'Mulai magang') : bulk ? `Simpan untuk ${count} mahasiswa` : 'Simpan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
