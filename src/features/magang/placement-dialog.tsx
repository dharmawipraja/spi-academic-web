import { Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { todayWita } from '@/lib/format'
import { useLecturers, usePartnerOptions } from '@/features/master/lookups'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

type Target = components['schemas']['BulkPlacementBody']['target']
type Named = { id: string; name: string }
// What the picked students have now; undefined means they differ (or aren't all loaded), so the field starts blank
export type Current = { ojtPartner?: Named | null; supervisor?: Named | null }

const NONE = 'none'
const MIXED = ''
const picked = (v: string) => v !== MIXED && v !== NONE

/**
 * Sets the tempat OJT, picked from the partners (mitra), and for Staf Akademik the dosen pembimbing, of one student or many.
 * Only a field the user touched is sent, so in a bulk edit the other one keeps each student's own value.
 * A dosen (`pickSupervisor` off) can only target their own students by id.
 * `startTraining` (In house students): both fields are required and sent, and the students become Training.
 */
export function PlacementDialog({
  target,
  count,
  name,
  studentId,
  current,
  pickSupervisor,
  startTraining = false,
  onDone,
  onClose,
}: {
  target: Target
  count: number
  // The student's name when there is one
  name?: string
  // Set only by the staff page for one student: links to their page (a dosen has no access to it)
  studentId?: string
  current: Current
  pickSupervisor: boolean
  startTraining?: boolean
  onDone: () => void
  onClose: () => void
}) {
  const qc = useQueryClient()
  const lecturers = useLecturers(pickSupervisor)
  const partners = usePartnerOptions()
  // Starting magang has no "Belum ada" to show, so an empty field starts on its placeholder
  const start = (now?: Named | null) => (now === undefined || (startTraining && !now) ? MIXED : (now?.id ?? NONE))
  const startPartner = start(current.ojtPartner)
  const startSupervisor = start(current.supervisor)
  const [partner, setPartner] = useState(startPartner)
  const [supervisor, setSupervisor] = useState(startSupervisor)
  // The day magang started: today, or earlier for one already under way; never later (the API refuses it)
  const [since, setSince] = useState(todayWita())
  const sinceError = !since ? 'Isi tanggal mulai magang.' : since < '2000-01-01' ? 'Tanggal paling awal 1 Januari 2000; periksa tahunnya.' : since > todayWita() ? 'Tanggal tidak boleh melewati hari ini.' : undefined
  const sinceOk = !sinceError
  const partnerChanged = partner !== startPartner
  const supervisorChanged = supervisor !== startSupervisor
  const bulk = count > 1
  const canSave = startTraining ? picked(partner) && picked(supervisor) && sinceOk : partnerChanged || supervisorChanged

  // An inactive pembimbing is no longer in the list, so keep the current one as an option
  const options: Named[] = [...(lecturers.data?.items ?? [])]
  if (current.supervisor && !options.some((l) => l.id === current.supervisor!.id)) options.push(current.supervisor)
  // The same for a tempat OJT beyond the listed partners
  const partnerOptions: Named[] = [...(partners.data?.items ?? [])]
  if (current.ojtPartner && !partnerOptions.some((p) => p.id === current.ojtPartner!.id)) partnerOptions.push(current.ojtPartner)

  const save = useMutation({
    mutationFn: async () => {
      const ojtPartnerId = partner === NONE ? null : partner
      if (!pickSupervisor) {
        const ids = 'ids' in target ? target.ids : []
        return unwrap(await api.POST('/api/me/supervised-students/bulk-placement', { body: { ids, ojtPartnerId } }))
      }
      const body: components['schemas']['BulkPlacementBody'] = { target }
      if (startTraining) Object.assign(body, { ojtPartnerId, supervisorId: supervisor, startTraining, since })
      else {
        if (partnerChanged) body.ojtPartnerId = ojtPartnerId
        if (supervisorChanged) body.supervisorId = supervisor === NONE ? null : supervisor
      }
      return unwrap(await api.POST('/api/students/bulk-placement', { body }))
    },
    onSuccess: ({ changed }) => {
      toast.success(!changed ? 'Tidak ada yang berubah' : startTraining ? `${changed} mahasiswa mulai magang` : `${changed} mahasiswa diperbarui`)
      qc.invalidateQueries({ queryKey: ['students'] })
      qc.invalidateQueries({ queryKey: ['supervised-students'] })
      onDone()
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{startTraining ? 'Mulai magang' : pickSupervisor ? 'Atur penempatan magang' : 'Atur tempat OJT'}</DialogTitle>
            <DialogDescription>{name ?? `${count} mahasiswa dipilih`}</DialogDescription>
            {studentId && (
              <Link to="/manajemen/mahasiswa/$id" params={{ id: studentId }} search={{}} className="text-sm underline">
                Buka data mahasiswa →
              </Link>
            )}
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="ojtPartner">Tempat OJT</FieldLabel>
              <Select value={partner} onValueChange={setPartner}>
                <SelectTrigger id="ojtPartner">
                  <SelectValue placeholder={startTraining ? 'Pilih mitra' : 'Beragam, tidak diubah'} />
                </SelectTrigger>
                <SelectContent>
                  {/* Shown only as the current state: a student in Training can't be left without one */}
                  {startPartner === NONE && <SelectItem value={NONE}>Belum ada</SelectItem>}
                  {partnerOptions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {partners.data?.items.length === 0 && <FieldDescription>Belum ada mitra. Staf Akademik menambahkannya di halaman Mitra.</FieldDescription>}
            </Field>
            {pickSupervisor && (
              <Field>
                <FieldLabel htmlFor="supervisor">Dosen pembimbing</FieldLabel>
                <Select value={supervisor} onValueChange={setSupervisor}>
                  <SelectTrigger id="supervisor">
                    <SelectValue placeholder={startTraining ? 'Pilih dosen' : 'Beragam, tidak diubah'} />
                  </SelectTrigger>
                  <SelectContent>
                    {startSupervisor === NONE && <SelectItem value={NONE}>Belum ada</SelectItem>}
                    {options.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            {startTraining && (
              <Field data-invalid={!sinceOk}>
                <FieldLabel htmlFor="magang-since">Mulai magang sejak</FieldLabel>
                <Input id="magang-since" type="date" className="w-48" min="2000-01-01" max={todayWita()} value={since} onChange={(e) => setSince(e.target.value)} aria-invalid={!sinceOk} />
                <FieldDescription className={sinceOk ? undefined : 'text-destructive'}>{sinceError ?? 'Hari ini, atau tanggal magang yang sudah berjalan.'}</FieldDescription>
              </Field>
            )}
            {startTraining ? (
              <FieldDescription>Status {bulk ? 'mahasiswa ini' : 'mahasiswa'} akan berubah dari In house menjadi Training.</FieldDescription>
            ) : (
              bulk && pickSupervisor && <FieldDescription>Kolom yang tidak diubah tetap seperti sekarang untuk tiap mahasiswa.</FieldDescription>
            )}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={!canSave || save.isPending}>
              {startTraining ? (bulk ? `Mulai magang untuk ${count} mahasiswa` : 'Mulai magang') : bulk ? `Simpan untuk ${count} mahasiswa` : 'Simpan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
