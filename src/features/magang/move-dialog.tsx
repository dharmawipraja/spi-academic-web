import { useState } from 'react'
import { api, unwrap } from '@/lib/api/client'
import { dateError } from '@/lib/magang'
import { todayWita } from '@/lib/format'
import { DateField, MagangDialog, type MagangDialogProps, PartnerField } from './magang-dialog'

/**
 * Pindah tempat: a new Tempat OJT from a day after the current place began; the pembimbing stays.
 * `dosen`: a dosen moves their own students, so `target` must be `{ ids }`.
 */
export function MoveDialog({ dosen = false, ...p }: MagangDialogProps & { dosen?: boolean }) {
  const now = p.current?.ojtPartner?.id ?? null
  const [partner, setPartner] = useState<string | null>(now)
  const [on, setOn] = useState(todayWita())
  const send = async () => {
    const ojtPartnerId = partner!
    if (dosen) return unwrap(await api.POST('/api/me/supervised-students/move', { body: { ids: 'ids' in p.target ? p.target.ids : [], ojtPartnerId, on } }))
    return unwrap(await api.POST('/api/magang/move', { body: { target: p.target, ojtPartnerId, on } }))
  }
  return (
    <MagangDialog {...p} title="Pindah tempat" canSave={!!partner && partner !== now && !dateError(on)} send={send}>
      <PartnerField value={partner} current={p.current?.ojtPartner} addLink={!dosen} onChange={setPartner} />
      <DateField id="magang-moved" label="Pindah sejak" value={on} onChange={setOn} />
    </MagangDialog>
  )
}
