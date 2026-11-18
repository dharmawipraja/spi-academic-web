import { useState } from 'react'
import { api, unwrap } from '@/lib/api/client'
import { dateError } from '@/lib/magang'
import { todayWita } from '@/lib/format'
import { DateField, MagangDialog, type MagangDialogProps, PartnerField, SupervisorField } from './magang-dialog'

/** Mulai magang for In house students: Tempat magang, dosen pembimbing and the first day; they become Training from that day. */
export function StartDialog(p: MagangDialogProps) {
  const [partner, setPartner] = useState<string | null>(null)
  const [supervisor, setSupervisor] = useState<string | null>(null)
  const [since, setSince] = useState(todayWita())
  return (
    <MagangDialog
      {...p}
      title="Mulai magang"
      canSave={!!partner && !!supervisor && !dateError(since)}
      send={async () => unwrap(await api.POST('/api/magang/start', { body: { target: p.target, ojtPartnerId: partner!, supervisorId: supervisor!, since } }))}
    >
      <PartnerField value={partner} addLink onChange={setPartner} />
      <SupervisorField value={supervisor} onChange={setSupervisor} />
      <DateField id="magang-since" label="Mulai" value={since} note="Hari ini, atau tanggal magang yang sudah berjalan." onChange={setSince} />
    </MagangDialog>
  )
}
