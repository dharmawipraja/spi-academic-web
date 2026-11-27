import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Empty } from '@/components/detail-sections'
import { INTAKE_WAVE_LABELS, LEVEL_LABELS, type Level } from '@/lib/labels'
import { originLabel } from '@/lib/origin'
import { NO_COHORT, NO_ORIGIN, type ProgramInput, type ProgramValues, changedFields, kelasMove, programSchema } from '@/lib/student-form'
import { type CardProps, CardForm, Rows, SectionCard } from './section-card'
import { ProgramFields } from './student-fields'
import type { Student } from './student-table'
import { placeError, useStudentPatch } from './use-student-patch'

const FIELDS = Object.keys(programSchema.shape)

const valuesOf = (s: Student): ProgramInput => ({
  jurusanId: s.jurusan.id,
  level: s.level,
  intakeYear: String(s.intakeYear),
  intakeWave: s.intakeWave,
  angkatan: String(s.angkatan),
  cohortId: s.cohort?.id ?? NO_COHORT,
  cameFromLevel: s.origin.fromLevel ?? NO_ORIGIN,
})
const toApi = (v: ProgramInput) => ({
  jurusanId: v.jurusanId,
  level: v.level as Level,
  intakeYear: Number(v.intakeYear),
  intakeWave: v.intakeWave,
  angkatan: Number(v.angkatan),
  cohortId: v.cohortId === NO_COHORT ? null : v.cohortId,
  cameFromLevel: v.cameFromLevel === NO_ORIGIN ? null : (v.cameFromLevel as Level),
})

export function ProgramCard(p: CardProps) {
  if (p.editing) return <ProgramForm {...p} />
  const s = p.student
  return (
    <SectionCard title="Program" editLabel="Ubah program" locked={p.locked} onEdit={p.onEdit}>
      <Rows
        rows={[
          { label: 'Jurusan', value: `${s.jurusan.code} - ${s.jurusan.name}` },
          { label: 'Program', value: LEVEL_LABELS[s.level] },
          { label: 'Tahun masuk', value: s.intakeYear },
          { label: 'Gelombang masuk', value: INTAKE_WAVE_LABELS[s.intakeWave] },
          { label: 'Angkatan', value: s.angkatan },
          { label: 'Kelas', value: s.cohort?.name ?? (s.leftCohort ? `${s.leftCohort.name} (sampai Lulus)` : <Empty />) },
          { label: 'Asal', value: originLabel(s.origin) },
        ]}
      />
    </SectionCard>
  )
}

function ProgramForm(p: CardProps) {
  // Taken once per Ubah: the save sends only what changed from what staff saw, so a colleague's change in between stays
  const [defaults] = useState(() => valuesOf(p.student))
  const form = useForm<ProgramInput, unknown, ProgramValues>({ resolver: zodResolver(programSchema), defaultValues: defaults })
  const patch = useStudentPatch(p.student)
  const [error, setError] = useState<string>()
  const submit = async (v: ProgramValues) => {
    setError(undefined)
    const original = toApi(defaults)
    const body = changedFields(original, toApi(v))
    if (Object.keys(body).length === 0) return p.onDone()
    try {
      const saved = await patch.mutateAsync(body)
      // What happened to the mata kuliah, as the note under Kelas said before saving
      const move = kelasMove({ from: original.cohortId, to: saved.cohort?.id ?? null, toName: saved.cohort?.name, status: saved.status, cleared: false })
      toast.success(move?.toast ? `Program ${saved.name} disimpan; ${move.toast}` : `Program ${saved.name} disimpan`)
      p.onDone()
    } catch (e) {
      setError(placeError(e, form, FIELDS))
    }
  }
  return (
    <CardForm title="Program" form={form} submitLabel="Simpan program" pending={patch.isPending} error={error} onSubmit={submit} onCancel={p.onDone} onDirty={p.onDirty}>
      <ProgramFields current={p.student} />
    </CardForm>
  )
}
