import { useState } from 'react'
import { FieldDescription } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import { dateError, moveMinDate } from '@/lib/magang'
import { formatTanggal, todayWita } from '@/lib/format'
import { DateField, MagangDialog, type MagangDialogProps, PartnerField } from './magang-dialog'

/**
 * Pindah tempat: a new Tempat magang from a day after the current place began; the dosen pembimbing stays. The current
 * place is text ("Sekarang: ..."), and "Pindah ke" starts empty (W-19). Staf Akademik only (owner, 2026-12-04).
 */
export function MoveDialog(p: MagangDialogProps) {
  const now = p.current?.ojtPartner ?? null
  const [partner, setPartner] = useState<string | null>(null)
  const [on, setOn] = useState(todayWita())
  // One student: the day must come after the current place began, which the API checks too. A bulk move leaves that to
  // the API's list of who was skipped.
  const since = p.count === 1 ? (p.current?.placeSince ?? null) : null
  const min = moveMinDate(since)
  // A place begun today can't be left until tomorrow; a wrong pick is fixed instead
  const startedToday = !!min && min > todayWita()
  const note = startedToday ? 'Baru mulai hari ini: untuk salah pilih tempat, pakai Perbaiki di bagian Magang.' : undefined
  const send = async () => unwrap(await api.POST('/api/magang/move', { body: { target: p.target, ojtPartnerId: partner!, on } }))
  return (
    <MagangDialog {...p} title="Pindah tempat" canSave={!!partner && partner !== now?.id && !startedToday && !dateError(on, undefined, min)} send={send}>
      {p.count === 1 && now && <FieldDescription className="wrap-break-word text-foreground">Sekarang: {now.name}{since ? ` (sejak ${formatTanggal(since)})` : ''}</FieldDescription>}
      <PartnerField value={partner} label="Pindah ke" addLink onChange={setPartner} />
      <DateField id="magang-moved" label="Pindah sejak" value={on} min={startedToday ? undefined : min} note={note} onChange={setOn} />
    </MagangDialog>
  )
}
