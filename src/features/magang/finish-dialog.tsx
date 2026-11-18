import { useState } from 'react'
import { FieldDescription } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import { dateError } from '@/lib/magang'
import { todayWita } from '@/lib/format'
import { DateField, MagangDialog, type MagangDialogProps } from './magang-dialog'

/** Kembali dari tempat magang: the students are back from the tempat magang and In house from that day, waiting for their laporan. */
export function FinishDialog(p: MagangDialogProps) {
  const [on, setOn] = useState(todayWita())
  return (
    <MagangDialog {...p} title="Kembali dari tempat magang" canSave={!dateError(on)} send={async () => unwrap(await api.POST('/api/magang/return', { body: { target: p.target, on } }))}>
      <DateField id="magang-finished" label="Kembali dari tempat magang" value={on} onChange={setOn} />
      <FieldDescription>Mahasiswa kembali In house. Tambahkan ke kelas kuliah semester ini di halaman Kelas Kuliah bila masih ada kuliah.</FieldDescription>
    </MagangDialog>
  )
}
