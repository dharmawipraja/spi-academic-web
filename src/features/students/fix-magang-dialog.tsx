import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { DateField, PartnerField, SupervisorField } from '@/features/magang/magang-dialog'
import { api, unwrap } from '@/lib/api/client'
import { type StudentHistory, dateError } from '@/lib/magang'

type Magang = StudentHistory['magang'][number]

// Perbaiki: corrects one place line of a magang (typo in Tempat OJT, a wrong day). The API checks the order of the dates.
export function FixMagangDialog({ place, magang, isFirst, isLast, onClose }: { place: Magang['places'][number]; magang: Magang; isFirst: boolean; isLast: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const [partner, setPartner] = useState<string | null>(place.partner.id)
  const [supervisor, setSupervisor] = useState<string | null>(magang.supervisor.id)
  const [from, setFrom] = useState(place.from ?? '')
  const [endedOn, setEndedOn] = useState(magang.endedOn ?? '')
  const showEnd = isLast && !!magang.endedOn
  // Only what changed is sent; an unchanged date isn't checked, as an imported one may be blank
  const body = {
    ...(partner && partner !== place.partner.id && { ojtPartnerId: partner }),
    ...(supervisor && supervisor !== magang.supervisor.id && { supervisorId: supervisor }),
    ...(from !== (place.from ?? '') && { from }),
    ...(showEnd && endedOn !== magang.endedOn && { endedOn }),
  }
  const bad = ('from' in body && !!dateError(from)) || ('endedOn' in body && !!dateError(endedOn))
  const save = useMutation({
    mutationFn: async () => unwrap(await api.PATCH('/api/magang/places/{id}', { params: { path: { id: place.id } }, body })),
    onSuccess: () => {
      for (const key of ['students', 'supervised-students', 'lecturers']) qc.invalidateQueries({ queryKey: [key] })
      toast.success('Magang diperbaiki')
      onClose()
    },
    // The API's own message says which date order or lock refused it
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
            <DialogTitle>Perbaiki magang</DialogTitle>
            <DialogDescription>{place.partner.name}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <PartnerField value={partner} current={place.partner} addLink onChange={setPartner} />
            <SupervisorField value={supervisor} current={magang.supervisor} onChange={setSupervisor} />
            <p className="-mt-2 text-sm text-muted-foreground">Berlaku untuk seluruh magang ini.</p>
            <DateField id="fix-from" label={isFirst ? 'Mulai magang' : 'Pindah sejak'} value={from} unchangedBlank={!place.from} onChange={setFrom} />
            {showEnd && <DateField id="fix-ended" label="Selesai" value={endedOn} onChange={setEndedOn} />}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={!Object.keys(body).length || bad || save.isPending}>
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
