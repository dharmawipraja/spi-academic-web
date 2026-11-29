import { FieldDescription } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import { MagangDialog, type MagangDialogProps } from './magang-dialog'

/** Luluskan, the only way to Lulus: kasir is read again, and each student with the laporan in, both nilai passed, every mata kuliah taken above 0 and biaya kuliah lunas becomes Lulus today and joins wisuda. The others are skipped and named, with what is missing. */
export function LuluskanDialog(p: MagangDialogProps) {
  return (
    <MagangDialog {...p} title="Luluskan" canSave send={async () => unwrap(await api.POST('/api/magang/luluskan', { body: { target: p.target } }))}>
      <FieldDescription>Data kasir dibaca lagi sekarang. Yang laporan akhirnya sudah diterima, nilai magang dan nilai tugas akhirnya lebih dari 0, setiap mata kuliah yang pernah diambilnya punya nilai lebih dari 0, dan biaya kuliahnya lunas menjadi Lulus hari ini dan ikut wisuda. Yang lain dilewati dan disebut dengan yang masih kurang.</FieldDescription>
    </MagangDialog>
  )
}
