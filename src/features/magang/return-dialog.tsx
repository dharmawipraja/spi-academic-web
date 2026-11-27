import { useState } from 'react'
import { FieldDescription } from '@/components/ui/field'
import { api, unwrap } from '@/lib/api/client'
import { dateError } from '@/lib/magang'
import { todayWita } from '@/lib/format'
import { DateField, MagangDialog, type MagangDialogProps } from './magang-dialog'

/** Kembali dari tempat magang: the students are back from the tempat magang and In house from that day, waiting for their laporan. Classes are never added here; the dialog says where to do it. */
export function ReturnDialog(p: MagangDialogProps) {
  const [on, setOn] = useState(todayWita())
  // One student: not before the current place began (the API checks too); a bulk return leaves that to its skipped list
  const min = (p.count === 1 && p.current?.placeSince) || undefined
  const kelas = p.current?.kelas
  return (
    <MagangDialog {...p} title="Kembali dari tempat magang" canSave={!dateError(on, undefined, min)} send={async () => unwrap(await api.POST('/api/magang/return', { body: { target: p.target, on } }))}>
      <DateField id="magang-finished" label="Kembali dari tempat magang" value={on} min={min} onChange={setOn} />
      {/* Back In house rejoins the kelas's classes by itself (the owner, 2026-11-20) */}
      <FieldDescription>{kelas ? `Ia langsung ikut lagi kelas kuliah di ${kelas} semester ini.` : 'Mahasiswa yang punya kelas langsung ikut lagi mata kuliah kelasnya semester ini.'}</FieldDescription>
    </MagangDialog>
  )
}
