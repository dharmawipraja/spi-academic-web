import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Empty } from '@/components/detail-sections'
import { useLecturers, usePartnerOptions } from '@/features/master/lookups'
import { type MagangInput, type MagangValues, changedFields, magangSchema } from '@/lib/student-form'
import { type CardProps, CardForm, Rows, SectionCard } from './section-card'
import { SelectField } from './select-field'
import type { Student } from './student-table'
import { placeError, useStudentPatch } from './use-student-patch'

const FIELDS = Object.keys(magangSchema.shape)
const NONE = 'none'
type Named = { id: string; name: string }

// Training, Lulus and Naik program keep their tempat OJT and pembimbing, so "Tanpa …" would be refused: it is hidden,
// and a field without one starts on "Pilih" (sent as none, like "Tanpa")
const placementKept = (s: Student) => s.status === 'training' || s.status === 'lulus' || s.status === 'naik_program'
const valuesOf = (s: Student): MagangInput => ({
  ojtPartnerId: s.ojtPartner?.id ?? (placementKept(s) ? '' : NONE),
  supervisorId: s.supervisor?.id ?? (placementKept(s) ? '' : NONE),
})
const idOrNull = (v: string) => (v === NONE || !v ? null : v)
const toApi = (v: MagangInput) => ({ ojtPartnerId: idOrNull(v.ojtPartnerId), supervisorId: idOrNull(v.supervisorId) })
// A pembimbing who has since left, or a tempat OJT beyond the listed partners, still shows, so opening the form doesn't drop them
const withCurrent = (list: Named[] | undefined, current: Named | null) =>
  [...(list ?? []), ...(current && !list?.some((x) => x.id === current.id) ? [current] : [])].map((x) => ({ value: x.id, label: x.name }))

export function MagangCard(p: CardProps) {
  if (p.editing) return <MagangForm {...p} />
  const s = p.student
  return (
    <SectionCard title="Magang" editLabel="Ubah magang" locked={p.locked} onEdit={p.onEdit}>
      <Rows
        rows={[
          { label: 'Tempat OJT', value: s.ojtPartner?.name ?? <Empty /> },
          { label: 'Dosen pembimbing', value: s.supervisor?.name ?? <Empty /> },
        ]}
      />
    </SectionCard>
  )
}

function MagangForm(p: CardProps) {
  const s = p.student
  const lecturers = useLecturers()
  const partners = usePartnerOptions()
  // Taken once per Ubah: the save sends only what changed from what staff saw, so a colleague's change in between stays
  const [defaults] = useState(() => valuesOf(s))
  const form = useForm<MagangInput, unknown, MagangValues>({ resolver: zodResolver(magangSchema), defaultValues: defaults })
  const patch = useStudentPatch(s.id)
  const [error, setError] = useState<string>()
  const submit = async (v: MagangValues) => {
    setError(undefined)
    const body = changedFields(toApi(defaults), toApi(v))
    if (Object.keys(body).length === 0) return p.onDone()
    try {
      const saved = await patch.mutateAsync(body)
      toast.success(`Magang ${saved.name} disimpan`)
      p.onDone()
    } catch (e) {
      setError(placeError(e, form, FIELDS))
    }
  }
  const kept = placementKept(s)
  return (
    <CardForm title="Magang" form={form} submitLabel="Simpan magang" pending={patch.isPending} error={error} onSubmit={submit} onCancel={p.onDone} onDirty={p.onDirty}>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField control={form.control} name="ojtPartnerId" label="Tempat OJT" options={[...(kept ? [] : [{ value: NONE, label: 'Tanpa tempat OJT' }]), ...withCurrent(partners.data?.items, s.ojtPartner)]} placeholder="Pilih tempat OJT" />
        <SelectField control={form.control} name="supervisorId" label="Dosen pembimbing" options={[...(kept ? [] : [{ value: NONE, label: 'Tanpa pembimbing' }]), ...withCurrent(lecturers.data?.items, s.supervisor)]} placeholder="Pilih dosen pembimbing" />
      </div>
    </CardForm>
  )
}
