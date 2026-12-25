import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { DateField, PartnerField, SupervisorField } from '@/features/magang/magang-dialog'
import { api, unwrap } from '@/lib/api/client'
import { STUDENT_STATUS_LABELS } from '@/lib/labels'
import { type StudentHistory, dateError, placeFirst } from '@/lib/magang'
import { refreshStudentViews } from '@/lib/student-views'
import type { Student } from './student-table'

type Magang = StudentHistory['magang'][number]

// What the magang's own request holds, for the message when only one of the two requests saved
const saved = (body: { supervisorId?: string; endedOn?: string }) => (body.endedOn && body.supervisorId ? 'Tanggal kembali dan dosen pembimbing' : body.endedOn ? 'Tanggal kembali' : 'Dosen pembimbing')

// Perbaiki: corrects one place line of a magang (typo in Tempat magang, a wrong day). The API checks the order of the dates.
// `isLatest`: the student's latest magang, whose end the current status's Sejak may stand for.
export function FixMagangDialog({ student, place, magang, isFirst, isLast, isLatest, onClose }: { student: Pick<Student, 'status' | 'statusSince'>; place: Magang['places'][number]; magang: Magang; isFirst: boolean; isLast: boolean; isLatest: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const [partner, setPartner] = useState<string | null>(place.partner.id)
  const [supervisor, setSupervisor] = useState<string | null>(magang.supervisor.id)
  const [from, setFrom] = useState(place.from ?? '')
  const [endedOn, setEndedOn] = useState(magang.endedOn ?? '')
  // A Berhenti's day is the Cuti or Keluar that stopped it: the API moves it only from Riwayat status (BERHENTI_DATE)
  const showEnd = isLast && !!magang.endedOn && magang.endedAs === 'kembali'
  const berhentiNote = isLast && magang.endedAs === 'berhenti'
  // The status day follows the fixed date where the API moves it too (fixMagangPlace): Training's Sejak is its Mulai, and an
  // In house that began on the latest magang's end (Kembali) follows that end
  const sinceNote = `Tanggal Sejak status ${STUDENT_STATUS_LABELS[student.status]} ikut berubah.`
  const fromMoves = isFirst && magang.endedAs === null && student.status === 'training'
  const endMoves = isLatest && student.statusSince === magang.endedOn && student.status === 'in_house'
  // Only what changed is sent; an unchanged date isn't checked, as an imported one may be blank. The place and the magang
  // are two routes. A running magang changes its dosen with Ganti dosen pembimbing, so only an ended one offers it here.
  const ended = magang.endedAs !== null
  const placeBody = {
    ...(partner && partner !== place.partner.id && { partnerId: partner }),
    ...(from !== (place.from ?? '') && { startedOn: from }),
  }
  const magangBody = {
    ...(ended && supervisor && supervisor !== magang.supervisor.id && { supervisorId: supervisor }),
    ...(showEnd && endedOn !== magang.endedOn && { endedOn }),
  }
  const changes = Object.keys(placeBody).length + Object.keys(magangBody).length
  const bad = ('startedOn' in placeBody && !!dateError(from)) || ('endedOn' in magangBody && !!dateError(endedOn))
  const save = useMutation({
    mutationFn: async () => {
      const steps = [
        ...(Object.keys(magangBody).length ? [{ name: saved(magangBody), send: async () => unwrap(await api.PATCH('/api/magang/{id}', { params: { path: { id: magang.id } }, body: magangBody })) }] : []),
        ...(Object.keys(placeBody).length ? [{ name: 'Tempat', send: async () => unwrap(await api.PATCH('/api/magang/places/{id}', { params: { path: { id: place.id } }, body: placeBody })) }] : []),
      ]
      if (placeFirst(place.from, magangBody.endedOn)) steps.reverse()
      for (const [i, step] of steps.entries()) {
        try {
          await step.send()
        } catch (e) {
          // Two requests: when the second fails the first is already saved, and the screen must not look unchanged
          const before = steps[i - 1]
          if (before && e instanceof Error) throw new Error(`${before.name} sudah disimpan; ${step.name.toLowerCase()} belum. ${e.message}`)
          throw e
        }
      }
    },
    onSuccess: () => {
      toast.success('Magang diperbaiki')
      onClose()
    },
    // The API's own message says which date order or lock refused it
    onError: (e) => toast.error(e.message),
    // Also after a failure: the first request may have saved
    onSettled: () => {
      void refreshStudentViews(qc)
    },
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
            <DialogTitle>Perbaiki magang</DialogTitle>
            <DialogDescription>{place.partner.name}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <PartnerField value={partner} current={place.partner} addLink onChange={setPartner} />
            {ended && (
              <>
                <SupervisorField all value={supervisor} current={magang.supervisor} onChange={setSupervisor} />
                <p className="-mt-2 text-sm text-muted-foreground">Berlaku untuk seluruh magang ini.</p>
              </>
            )}
            <DateField id="fix-from" label={isFirst ? 'Mulai magang' : 'Pindah sejak'} value={from} unchangedBlank={!place.from} note={fromMoves ? sinceNote : undefined} onChange={setFrom} />
            {showEnd && <DateField id="fix-ended" label="Kembali" value={endedOn} note={endMoves ? sinceNote : undefined} onChange={setEndedOn} />}
            {berhentiNote && <p className="text-sm text-muted-foreground">Tanggal berhentinya sama dengan tanggal status yang menghentikannya. Ubah lewat Perbaiki pada baris itu di Riwayat status.</p>}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={!changes || bad || save.isPending}>
              Perbaiki magang
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
