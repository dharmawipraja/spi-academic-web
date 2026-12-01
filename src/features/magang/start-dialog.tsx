import { useState } from 'react'
import { FieldDescription } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import { dateError } from '@/lib/magang'
import { todayWita } from '@/lib/format'
import { DateField, MagangDialog, type MagangDialogProps, PartnerField, SupervisorField } from './magang-dialog'

/**
 * Mulai magang for In house students: Tempat magang, dosen pembimbing and the first day; they become Training from that day.
 * With `again` (one student whose last magang ended Berhenti, or Kembali with a failed nilai magang; `current` is that magang's tempat and dosen) it is "Mulai magang lagi", prefilled with that tempat and dosen.
 */
export function StartDialog(p: MagangDialogProps) {
  const again = p.again && p.count === 1 ? p.current : undefined
  const [partner, setPartner] = useState<string | null>(again?.ojtPartner?.id ?? null)
  const [supervisor, setSupervisor] = useState<string | null>(again?.supervisor?.id ?? null)
  const [since, setSince] = useState(todayWita())
  return (
    <MagangDialog
      {...p}
      title={again ? 'Mulai magang lagi' : 'Mulai magang'}
      canSave={!!partner && !!supervisor && !dateError(since)}
      send={async () => unwrap(await api.POST('/api/magang/start', { body: { target: p.target, ojtPartnerId: partner!, supervisorId: supervisor!, since } }))}
    >
      {again && (
        <FieldDescription>
          {p.again === 'berhenti' ? `Berhenti di ${again.ojtPartner?.name}.` : `Nilai magang di ${again.ojtPartner?.name} tidak lulus.`} Tempat dan dosen pembimbingnya diisi dari magang itu; ganti bila perlu.
        </FieldDescription>
      )}
      <PartnerField value={partner} current={again?.ojtPartner} addLink onChange={setPartner} />
      <SupervisorField value={supervisor} current={again?.supervisor} onChange={setSupervisor} />
      <DateField id="magang-since" label="Mulai" value={since} note="Hari ini, atau tanggal magang yang sudah berjalan." onChange={setSince} />
      <FieldDescription>Selama magang ia tidak ikut kelas kuliah: namanya tetap di daftar kelas kuliah semester ini dengan tanda, dan ia ikut lagi setelah Kembali dari tempat magang.</FieldDescription>
    </MagangDialog>
  )
}
