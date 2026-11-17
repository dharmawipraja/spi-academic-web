import { useState } from 'react'
import { FieldDescription } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import { dateError } from '@/lib/magang'
import { todayWita } from '@/lib/format'
import { DateField, MagangDialog, type MagangDialogProps } from './magang-dialog'

/** Selesai magang: the students are back from the hotel and In house from that day, waiting for their laporan. */
export function FinishDialog(p: MagangDialogProps) {
  const [on, setOn] = useState(todayWita())
  return (
    <MagangDialog {...p} title="Selesai magang" canSave={!dateError(on)} send={async () => unwrap(await api.POST('/api/magang/finish', { body: { target: p.target, on } }))}>
      <DateField id="magang-finished" label="Selesai magang" value={on} onChange={setOn} />
      <FieldDescription>Mahasiswa kembali In house. Tambahkan ke kelas kuliah semester ini di halaman Kelas Kuliah bila masih ada kuliah.</FieldDescription>
    </MagangDialog>
  )
}
