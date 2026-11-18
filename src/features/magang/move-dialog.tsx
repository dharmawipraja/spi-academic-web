import { useState } from 'react'
import { api, unwrap } from '@/lib/api/client'
import { dateError, moveMinDate } from '@/lib/magang'
import { formatTanggal, todayWita } from '@/lib/format'
import { DateField, MagangDialog, type MagangDialogProps, PartnerField } from './magang-dialog'

/**
 * Pindah tempat: a new Tempat magang from a day after the current place began; the dosen pembimbing stays.
 * `dosen`: a dosen moves their own students, so `target` must be `{ ids }`.
 */
export function MoveDialog({ dosen = false, ...p }: MagangDialogProps & { dosen?: boolean }) {
  const now = p.current?.ojtPartner?.id ?? null
  const [partner, setPartner] = useState<string | null>(now)
  const [on, setOn] = useState(todayWita())
  // One student: the day must come after the current place began, which the API checks too. A bulk move leaves that to
  // the API's list of who was skipped.
  const since = p.count === 1 ? (p.current?.placeSince ?? null) : null
  const min = moveMinDate(since)
  // A place begun today can't be left until tomorrow; a wrong pick is fixed instead (a dosen asks Staf Akademik)
  const startedToday = !!min && min > todayWita()
  const note = since && `Tempat sekarang sejak ${formatTanggal(since)}.${startedToday ? ` Baru mulai hari ini: untuk salah pilih tempat, ${dosen ? 'minta Staf Akademik memperbaikinya' : 'pakai Perbaiki di bagian Magang'}.` : ''}`
  const send = async () => {
    const ojtPartnerId = partner!
    if (dosen) return unwrap(await api.POST('/api/me/supervised-students/move', { body: { ids: 'ids' in p.target ? p.target.ids : [], ojtPartnerId, on } }))
    return unwrap(await api.POST('/api/magang/move', { body: { target: p.target, ojtPartnerId, on } }))
  }
  return (
    <MagangDialog {...p} title="Pindah tempat" canSave={!!partner && partner !== now && !startedToday && !dateError(on, undefined, min)} send={send}>
      <PartnerField value={partner} current={p.current?.ojtPartner} addLink={!dosen} onChange={setPartner} />
      <DateField id="magang-moved" label="Pindah sejak" value={on} min={startedToday ? undefined : min} note={note || undefined} onChange={setOn} />
    </MagangDialog>
  )
}
