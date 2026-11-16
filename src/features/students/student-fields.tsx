import { type Control, Controller, type FieldValues, type Path, useFormContext, useWatch } from 'react-hook-form'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useCohorts, useJurusan } from '@/features/master/lookups'
import { formatRupiah, formatWita } from '@/lib/format'
import { LEVELS, LEVEL_LABELS, type Level } from '@/lib/labels'
import { INTAKE_YEARS, NO_COHORT, NO_ORIGIN, type PaymentInput, type ProgramInput, kelasMove, levelsBelow, parseAmount, remaining } from '@/lib/student-form'
import { SelectField } from './select-field'
import type { Student } from './student-table'

// One labelled text input of the surrounding form; its id is its name
export function TextField({ name, label, required, hint, mono, numeric, type, min, max }: { name: string; label: string; required?: boolean; hint?: string; mono?: boolean; numeric?: boolean; type?: 'date'; min?: string; max?: string }) {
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
          <Input {...field} id={name} type={type} min={min} max={max} className={mono ? 'font-mono' : undefined} inputMode={numeric ? 'numeric' : undefined} aria-required={required} aria-invalid={fieldState.invalid} />
          {hint && <FieldDescription>{hint}</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}

// Jurusan, Program, Tahun masuk, Angkatan, Kelas and Asal. With `current`, the entry being changed; without, a new one.
export function ProgramFields({ current }: { current?: Student }) {
  const form = useFormContext<ProgramInput>()
  const { control } = form
  const jurusan = useJurusan()
  const [level, jurusanId, year, cohortId] = useWatch({ control, name: ['level', 'jurusanId', 'intakeYear', 'cohortId'] })
  // What a graduate finished is locked; the next program is a new row, made with Lanjut program
  const graduated = current?.status === 'lulus' || current?.status === 'naik_program'
  const ready = Boolean(jurusanId && level && year)
  const cohorts = useCohorts(ready ? { jurusanId, level: level as Level } : undefined)
  const cohortOptions = ready ? (cohorts.data?.items.filter((c) => c.intakeYear === Number(year)) ?? []) : []
  // A select shows its placeholder only while empty, so the chosen kelas itself reads as loading rather than blank
  const loading = ready && cohorts.isLoading
  // A kelas only fits one jurusan, program and tahun masuk, so changing those clears it
  const clearCohort = () => form.setValue('cohortId', NO_COHORT)
  // Asal is set on a new entry, or on one that did not continue from another
  const showOrigin = !current || !current.origin.fromProfileId
  // A new Program may no longer be above the chosen Asal: back to Baru
  const programChosen = () => {
    clearCohort()
    const from = form.getValues('cameFromLevel')
    if (from !== NO_ORIGIN && !levelsBelow(form.getValues('level') as Level).includes(from as Level)) form.setValue('cameFromLevel', NO_ORIGIN)
  }
  // What happens to the student's kelas kuliah when the kelas changes, said under Kelas before saving
  const move = current
    ? kelasMove({
        from: current.cohort?.id ?? null,
        to: cohortId === NO_COHORT ? null : cohortId,
        toName: cohortOptions.find((c) => c.id === cohortId)?.name ?? 'baru',
        status: current.status,
        cleared: cohortId === NO_COHORT && (year !== String(current.intakeYear) || jurusanId !== current.jurusan.id || level !== current.level),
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
        <TextField name="angkatan" label="Angkatan" required numeric hint="Nomor angkatan, contoh 26" />
        {/* A Naik program entry never sits in a kelas again (the API answers PROGRAM_LOCKED) */}
        <SelectField
          control={control}
          name="cohortId"
          label="Kelas"
          options={loading ? [{ value: cohortId, label: 'Memuat kelas…' }] : [{ value: NO_COHORT, label: 'Tanpa kelas' }, ...cohortOptions.map((c) => ({ value: c.id, label: c.name }))]}
          disabled={!ready || loading || current?.status === 'naik_program'}
        />
      </div>
      {showOrigin && <SelectField control={control} name="cameFromLevel" label="Asal" options={[{ value: NO_ORIGIN, label: 'Baru' }, ...levelsBelow(level as Level).map((l) => ({ value: l, label: `Lanjut dari ${LEVEL_LABELS[l]}` }))]} disabled={!level} />}
      {ready && cohorts.isSuccess && cohortOptions.length === 0 && (
        <FieldDescription>Belum ada kelas untuk {jurusan.data?.items.find((j) => j.id === jurusanId)?.code} {LEVEL_LABELS[level as Level]} {year}. Buat dulu di halaman Kelas bila perlu.</FieldDescription>
      )}
      {move && <FieldDescription>{move.note}</FieldDescription>}
      {graduated && <FieldDescription>Program dan jurusan mahasiswa yang sudah Lulus atau Naik program tidak bisa diubah. Untuk program berikutnya, gunakan Lanjut program.</FieldDescription>}
    </>
  )
}

// Total bayar and Sudah dibayar with how each will read; with `stamp`, when they last changed and by whom
export function PaymentFields({ stamp }: { stamp?: Student }) {
  const { control } = useFormContext<PaymentInput>()
  const [total, paid] = useWatch({ control, name: ['totalFee', 'paidAmount'] })
  return (
    <>
      <AmountField control={control} name="totalFee" label="Total bayar (Rp)" hint={totalHint(total)} />
      <AmountField control={control} name="paidAmount" label="Sudah dibayar (Rp)" hint={paidHint(total, paid)} stamp={stamp} />
    </>
  )
}

// How each amount will read, so a missing or extra zero shows before saving
const totalHint = (v: string) => {
  if (v.trim() === '') return 'Kosong berarti belum diisi'
  const n = parseAmount(v)
  return Number.isNaN(n) ? undefined : formatRupiah(n)
}
// The paid amount, then what's left: the Sisa bayar the table will show
const paidHint = (total: string, paid: string) => {
  if (total.trim() === '') return undefined
  const p = parseAmount(paid)
  const left = remaining(total, paid)
  if (Number.isNaN(p)) return undefined
  if (Number.isNaN(left) || left < 0) return formatRupiah(p)
  return `${formatRupiah(p)} · ${left === 0 ? 'Lunas' : `Sisa ${formatRupiah(left)}`}`
}

// A rupiah input; with `stamp`, it also says when the amounts last changed and by whom
function AmountField<T extends FieldValues>({ control, name, label, hint, stamp }: { control: Control<T>; name: Path<T>; label: string; hint?: string; stamp?: Student }) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input {...field} value={field.value as string} id={name} inputMode="numeric" aria-invalid={fieldState.invalid} />
          {hint && <FieldDescription>{hint}</FieldDescription>}
          {stamp?.balanceUpdatedAt && (
            <FieldDescription>
              Pembayaran terakhir diubah {formatWita(stamp.balanceUpdatedAt)}
              {stamp.balanceUpdatedBy && ` oleh ${stamp.balanceUpdatedBy.name}`}
            </FieldDescription>
          )}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
}
