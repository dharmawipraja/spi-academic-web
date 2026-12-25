import { FieldDescription } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import { joinClauses, luluskanAsks } from '@/lib/magang'
import { MagangDialog, type MagangDialogProps } from './magang-dialog'

/** Luluskan, the only way to Lulus: kasir is read again, and each student with the laporan in and every condition met (`luluskanAsks`) becomes Lulus today and joins wisuda. The others are skipped and named, with what is missing. */
export function LuluskanDialog(p: MagangDialogProps) {
  return (
    <MagangDialog {...p} title="Luluskan" canSave send={async () => unwrap(await api.POST('/api/magang/luluskan', { body: { target: p.target } }))}>
      <FieldDescription>Data kasir dibaca lagi sekarang. Yang laporan akhirnya sudah diterima, {joinClauses(luluskanAsks('staff'))} menjadi Lulus hari ini dan ikut wisuda. Yang lain dilewati dan disebut dengan yang masih kurang.</FieldDescription>
    </MagangDialog>
  )
}
