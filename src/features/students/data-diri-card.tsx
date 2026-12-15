import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Empty } from '@/components/detail-sections'
import { formatTanggal, todayWita } from '@/lib/format'
import { GENDER_LABELS } from '@/lib/labels'
import { type DataDiriInput, type DataDiriValues, changedFields, dataDiriSchema } from '@/lib/student-form'
import { type CardProps, CardForm, Rows, SectionCard } from './section-card'
import { SelectField } from '@/components/select-field'
import { KasirNimCheck } from './kasir-nim-check'
import { TextField } from './student-fields'
import type { Student } from './student-table'
import { placeError, useStudentPatch } from './use-student-patch'

type Props = CardProps & { scope?: string; otherLevels?: string }
const FIELDS = Object.keys(dataDiriSchema.shape)

const valuesOf = (s: Student): DataDiriInput => ({ name: s.name, nim: s.nim, nik: s.nik ?? '', gender: s.gender, birthPlace: s.birthPlace ?? '', birthDate: s.birthDate ?? '', phone: s.phone ?? '', email: s.email ?? '', address: s.address ?? '', emergencyName: s.emergencyName ?? '', emergencyRelation: s.emergencyRelation ?? '', emergencyPhone: s.emergencyPhone ?? '' })
const toApi = (v: DataDiriInput) => ({ name: v.name, nim: v.nim, nik: v.nik || null, gender: v.gender as Student['gender'], birthPlace: v.birthPlace, birthDate: v.birthDate, phone: v.phone, email: v.email || null, address: v.address || null, emergencyName: v.emergencyName || null, emergencyRelation: v.emergencyRelation || null, emergencyPhone: v.emergencyPhone || null })

// The same order read-only and in the form, so Ubah puts the cursor in Nama
export function DataDiriCard(p: Props) {
  if (p.editing) return <DataDiriForm {...p} />
  const s = p.student
  return (
    <SectionCard title="Data diri" editLabel="Ubah data diri" scope={p.scope} locked={p.locked} onEdit={p.onEdit}>
      <Rows
        rows={[
          { label: 'Nama lengkap', value: s.name },
          { label: 'NIM', value: <span className="font-mono">{s.nim}</span> },
          { label: 'NIK', value: s.nik ? <span className="font-mono">{s.nik}</span> : <Empty /> },
          { label: 'Gender', value: GENDER_LABELS[s.gender] },
          { label: 'Tempat lahir', value: s.birthPlace ?? <Empty /> },
          { label: 'Tanggal lahir', value: s.birthDate ? formatTanggal(s.birthDate) : <Empty /> },
          { label: 'No HP', value: s.phone ?? <Empty /> },
          { label: 'Email', value: s.email ?? <Empty /> },
          { label: 'Alamat', value: s.address ? <span className="whitespace-pre-line">{s.address}</span> : <Empty /> },
          { label: 'Kontak darurat', value: s.emergencyName ? `${s.emergencyName} (${s.emergencyRelation}) · ${s.emergencyPhone}` : <Empty /> },
        ]}
      />
    </SectionCard>
  )
}

function DataDiriForm(p: Props) {
  // Taken once per Ubah: the save sends only what changed from what staff saw, so a colleague's change in between stays
  const [defaults] = useState(() => valuesOf(p.student))
  const form = useForm<DataDiriInput, unknown, DataDiriValues>({ resolver: zodResolver(dataDiriSchema), defaultValues: defaults })
  const patch = useStudentPatch(p.student)
  const nim = useWatch({ control: form.control, name: 'nim' })
  const locked = p.student.paidAmount !== null
  const [error, setError] = useState<string>()
  const submit = async (v: DataDiriValues) => {
    setError(undefined)
    const body = changedFields(toApi(defaults), toApi(v))
    if (Object.keys(body).length === 0) return p.onDone()
    try {
      const saved = await patch.mutateAsync(body)
      toast.success(`Data diri ${saved.name} disimpan`)
      p.onDone()
    } catch (e) {
      setError(placeError(e, form, FIELDS))
    }
  }
  return (
    <CardForm title="Data diri" scope={p.scope} form={form} submitLabel="Simpan data diri" pending={patch.isPending} error={error} onSubmit={submit} onCancel={p.onDone} onDirty={p.onDirty}>
      <TextField name="name" label="Nama lengkap" required />
      <TextField
        name="nim"
        label="NIM"
        required
        mono
        hint={[locked && 'NIM ini cocok dengan kasir; hanya bisa diganti ke NIM lain yang ada di kasir', p.otherLevels && `NIM ini juga dipakai data ${p.otherLevels}`].filter(Boolean).join('. ') || undefined}
        after={<KasirNimCheck nim={nim} locked={locked} currentNim={p.student.nim} />}
      />
      <TextField name="nik" label="NIK" mono numeric hint="16 angka sesuai KTP" />
      <SelectField
        control={form.control}
        name="gender"
        label="Gender"
        options={[
          { value: 'l', label: GENDER_LABELS.l },
          { value: 'p', label: GENDER_LABELS.p },
        ]}
        required
      />
      <TextField name="birthPlace" label="Tempat lahir" required />
      <TextField name="birthDate" label="Tanggal lahir" required type="date" min="1950-01-01" max={todayWita()} />
      <TextField name="phone" label="No HP" required tel />
      {/* The API ends a temporary password still waiting when the email changes (SAK-72) */}
      <TextField name="email" label="Email" hint="Mengganti email akun yang menunggu login membatalkan kata sandi sementara yang sudah dikirim. Aktifkan akun login lagi untuk email baru." />
      <TextField name="address" label="Alamat" multiline hint="Boleh kosong" />
      <TextField name="emergencyName" label="Kontak darurat" hint="Boleh kosong. Orang yang bisa dihubungi saat darurat; isi ketiganya atau kosongkan" />
      <TextField name="emergencyRelation" label="Hubungan kontak darurat" hint="Contoh: Ibu, Kakak, Paman" />
      <TextField name="emergencyPhone" label="No HP kontak darurat" tel />
    </CardForm>
  )
}
