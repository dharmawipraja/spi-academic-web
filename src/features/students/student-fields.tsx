import type { ReactNode } from 'react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useCohorts } from '@/features/cohorts/use-cohorts'
import { useJurusan } from '@/features/jurusan/use-jurusan'
import { INTAKE_WAVE_LABELS, INTAKE_WAVES, LEVELS, LEVEL_LABELS, type IntakeWave, type Level } from '@/lib/labels'
import { INTAKE_YEARS, NO_COHORT, NO_ORIGIN, type ProgramInput, kelasMove, levelsBelow } from '@/lib/student-form'
import { SelectField } from '@/components/select-field'
import type { Student } from './student-table'

// One labelled text input of the surrounding form; its id is its name. multiline makes it a textarea (Alamat); tel opens the
// phone keyboard (a No HP)
export function TextField({ name, label, required, hint, mono, numeric, tel, type, min, max, after, multiline }: { name: string; label: string; required?: boolean; hint?: string; mono?: boolean; numeric?: boolean; tel?: boolean; type?: 'date'; min?: string; max?: string; after?: ReactNode; multiline?: boolean }) {
  const { control } = useFormContext()
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>
            {label}
            {required && <span aria-hidden className="text-destructive"> *</span>}
          </FieldLabel>
          {multiline ? (
            <Textarea {...field} id={name} rows={3} aria-required={required} aria-invalid={fieldState.invalid} />
          ) : (
            <Input {...field} id={name} type={tel ? 'tel' : type} min={min} max={max} className={mono ? 'font-mono' : undefined} inputMode={tel ? 'tel' : numeric ? 'numeric' : undefined} autoComplete={tel ? 'tel' : undefined} aria-required={required} aria-invalid={fieldState.invalid} />
          )}
          {hint && <FieldDescription>{hint}</FieldDescription>}
          {after}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}

// Jurusan, Program, Tahun masuk, Gelombang masuk, Angkatan, Kelas and Asal. With `current`, the entry being changed; without, a new one.
export function ProgramFields({ current }: { current?: Student }) {
  const form = useFormContext<ProgramInput>()
  const { control } = form
  const jurusan = useJurusan()
  const [level, jurusanId, year, wave, cohortId] = useWatch({ control, name: ['level', 'jurusanId', 'intakeYear', 'intakeWave', 'cohortId'] })
  // What a graduate finished is locked; the next program is a new row, made with Lanjut program
  const graduated = current?.status === 'lulus' || current?.status === 'naik_program'
  // A kelas mixes programs (SPI, 2026-11-27), so its choices depend on the jurusan and the intake only
  const ready = Boolean(jurusanId && year)
  const cohorts = useCohorts(ready ? { jurusanId } : undefined)
  const cohortOptions = ready ? (cohorts.data?.items.filter((c) => c.intakeYear === Number(year) && c.intakeWave === (wave ?? 'reguler')) ?? []) : []
  // A select shows its placeholder only while empty, so the chosen kelas itself reads as loading rather than blank
  const loading = ready && cohorts.isLoading
  // A kelas only fits one jurusan, tahun masuk and gelombang masuk, so changing those clears it
  const clearCohort = () => form.setValue('cohortId', NO_COHORT)
  // Asal is set on a new entry, or on one that did not continue from another
  const showOrigin = !current || !current.origin.fromProfileId
  // A new Program may no longer be above the chosen Asal: back to Baru
  const programChosen = () => {
    const from = form.getValues('cameFromLevel')
    if (from !== NO_ORIGIN && !levelsBelow(form.getValues('level') as Level).includes(from as Level)) form.setValue('cameFromLevel', NO_ORIGIN)
  }
  // What happens to the student's mata kuliah when the kelas changes, said under Kelas before saving
  const move = current
    ? kelasMove({
        from: current.cohort?.id ?? null,
        to: cohortId === NO_COHORT ? null : cohortId,
        toName: cohortOptions.find((c) => c.id === cohortId)?.name ?? 'baru',
        status: current.status,
        cleared: cohortId === NO_COHORT && (year !== String(current.intakeYear) || wave !== current.intakeWave || jurusanId !== current.jurusan.id),
      })
    : null
  // A stored year outside the list still shows
  const years = !current || INTAKE_YEARS.includes(current.intakeYear) ? INTAKE_YEARS : [...INTAKE_YEARS, current.intakeYear].sort((a, b) => b - a)
  return (
    <>
      <SelectField control={control} name="jurusanId" label="Jurusan" options={(jurusan.data?.items ?? []).map((j) => ({ value: j.id, label: `${j.code} - ${j.name}` }))} onChange={clearCohort} placeholder="Pilih jurusan" disabled={graduated} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField control={control} name="level" label="Program" options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] }))} onChange={programChosen} disabled={graduated} required />
        <SelectField control={control} name="intakeYear" label="Tahun masuk" options={years.map((y) => ({ value: String(y), label: String(y) }))} onChange={clearCohort} required />
        <SelectField control={control} name="intakeWave" label="Gelombang masuk" options={INTAKE_WAVES.map((w) => ({ value: w, label: INTAKE_WAVE_LABELS[w] }))} onChange={clearCohort} required />
        <TextField name="angkatan" label="Angkatan" required numeric hint="Nomor angkatan, contoh 26" />
        {/* A Lulus or Naik program entry never sits in a kelas again (the API answers PROGRAM_LOCKED) */}
        <SelectField
          control={control}
          name="cohortId"
          label="Kelas"
          options={loading ? [{ value: cohortId, label: 'Memuat kelas…' }] : [{ value: NO_COHORT, label: 'Tanpa kelas' }, ...cohortOptions.map((c) => ({ value: c.id, label: c.name }))]}
          disabled={!ready || loading || graduated}
        />
      </div>
      {showOrigin && <SelectField control={control} name="cameFromLevel" label="Asal" options={[{ value: NO_ORIGIN, label: 'Baru' }, ...levelsBelow(level as Level).map((l) => ({ value: l, label: `Lanjut dari ${LEVEL_LABELS[l]}` }))]} disabled={!level} />}
      {ready && cohorts.isSuccess && cohortOptions.length === 0 && (
        <FieldDescription>Belum ada kelas {INTAKE_WAVE_LABELS[(wave ?? 'reguler') as IntakeWave]} untuk {jurusan.data?.items.find((j) => j.id === jurusanId)?.code} {year}. Buat dulu di halaman Kelas bila perlu.</FieldDescription>
      )}
      {move && <FieldDescription>{move.note}</FieldDescription>}
      {graduated && <FieldDescription>Program, jurusan dan kelas mahasiswa yang sudah Lulus atau Naik program tidak bisa diubah. Untuk program berikutnya, gunakan Lanjut program.</FieldDescription>}
    </>
  )
}
