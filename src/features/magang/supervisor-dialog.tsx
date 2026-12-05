import { useState } from 'react'
import { api, unwrap } from '@/lib/api/client'
import { MagangDialog, type MagangDialogProps, SupervisorField } from './magang-dialog'

/** Ganti dosen pembimbing on the magang under way; the audit log keeps the old one. */
export function SupervisorDialog(p: MagangDialogProps) {
  const now = p.current?.supervisor?.id ?? null
  const [supervisor, setSupervisor] = useState<string | null>(now)
  return (
    <MagangDialog
      {...p}
      title="Ganti dosen pembimbing"
      canSave={!!supervisor && supervisor !== now}
      send={async () => unwrap(await api.POST('/api/magang/supervisor', { body: { target: p.target, supervisorId: supervisor! } }))}
    >
      <SupervisorField value={supervisor} current={p.current?.supervisor} clears={supervisor !== now} onChange={setSupervisor} />
    </MagangDialog>
  )
}
