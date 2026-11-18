import { FieldDescription } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import { MagangDialog, type MagangDialogProps } from './magang-dialog'

/** Luluskan: kasir is read again, and each student with biaya kuliah lunas becomes Lulus today and joins wisuda. The others are skipped and named, with what is still owed. */
export function LuluskanDialog(p: MagangDialogProps) {
  return (
    <MagangDialog {...p} title="Luluskan" canSave send={async () => unwrap(await api.POST('/api/magang/luluskan', { body: { target: p.target } }))}>
      <FieldDescription>Data kasir dibaca lagi sekarang. Yang biaya kuliahnya sudah lunas menjadi Lulus hari ini dan ikut wisuda; yang belum dilewati dan dicatat dengan sisanya.</FieldDescription>
    </MagangDialog>
  )
}
