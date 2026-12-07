import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { FieldGroup } from '@/components/ui/field'
import { UnsavedChangesGuard } from '@/components/unsaved-changes'
import { TextField } from '@/features/students/student-fields'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'

// Pengaturan dokumen: the values printed on the dokumen kelulusan, and the running No Sertifikat (template SPI, 2026-12-06)
type Settings = components['schemas']['Settings']
const SETTINGS_KEY = ['settings']

const TEXT_FIELDS = [
  ['schoolNameId', 'Nama sekolah (Indonesia)'],
  ['schoolShortName', 'Singkatan sekolah'],
  ['schoolNameEn', 'Nama sekolah (Inggris)'],
  ['licenseNumber', 'Nomor ijin operasional'],
  ['city', 'Kota (baris tanggal)'],
  ['directorName', 'Nama Direktur'],
  ['headOfEducationName', 'Nama Kepala Bidang Pendidikan dan Pelatihan'],
  ['jurusanLabel', 'Jurusan di transkrip'],
  ['programNameD1', 'Nama program D1'],
  ['programNameD2', 'Nama program D2'],
  ['programNameD3', 'Nama program D3'],
] as const

const text = z.string().trim().min(1, 'Wajib diisi').max(200, 'Paling banyak 200 karakter')
const schema = z.object({
  schoolNameId: text,
  schoolShortName: text,
  schoolNameEn: text,
  licenseNumber: text,
  city: text,
  directorName: text,
  headOfEducationName: text,
  jurusanLabel: text,
  programNameD1: text,
  programNameD2: text,
  programNameD3: text,
  nextCertificateNumber: z.string().trim().regex(/^[1-9]\d{0,9}$/, 'Isi angka bulat mulai 1').transform(Number).pipe(z.number().max(2_147_483_647, 'Angka terlalu besar')),
})
type Input = z.input<typeof schema>
type Values = z.output<typeof schema>

const toInput = (s: Settings): Input => ({ ...Object.fromEntries(TEXT_FIELDS.map(([k]) => [k, s[k]])), nextCertificateNumber: String(s.nextCertificateNumber) }) as Input

export function SettingsPage() {
  const query = useQuery({ queryKey: SETTINGS_KEY, queryFn: async () => unwrap(await api.GET('/api/settings')) })
  if (query.isError) return <p className="text-sm text-destructive">Gagal memuat Pengaturan dokumen.</p>
  if (!query.data) return <p className="text-muted-foreground">Memuat...</p>
  return <SettingsForm settings={query.data} />
}

function SettingsForm({ settings }: { settings: Settings }) {
  const qc = useQueryClient()
  const form = useForm<Input, unknown, Values>({ resolver: zodResolver(schema), defaultValues: toInput(settings) })
  const [error, setError] = useState<string>()
  const save = useMutation({
    mutationFn: async (body: Values) => unwrap(await api.PUT('/api/settings', { body })),
    onSuccess: (saved) => {
      qc.setQueryData(SETTINGS_KEY, saved)
      form.reset(toInput(saved))
      toast.success('Pengaturan dokumen disimpan')
    },
  })
  const submit = async (v: Values) => {
    setError(undefined)
    try {
      await save.mutateAsync(v)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NOMOR_SERTIFIKAT_TERPAKAI') {
        // The page is stale: show the current count in the field, keeping what else was typed
        const fresh = await api.GET('/api/settings')
        if (fresh.data) {
          qc.setQueryData(SETTINGS_KEY, fresh.data)
          form.setValue('nextCertificateNumber', String(fresh.data.nextCertificateNumber), { shouldDirty: true })
        }
        form.setError('nextCertificateNumber', { message: 'Nomor ini sudah terpakai sejak halaman dibuka. Nomor berikutnya sudah diperbarui, periksa lalu simpan lagi.' }, { shouldFocus: true })
      } else setError(e instanceof ApiError ? e.message : 'Terjadi kesalahan. Coba lagi.')
    }
  }
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <UnsavedChangesGuard when={form.formState.isDirty} />
      <h1 className="text-xl font-semibold">Pengaturan dokumen</h1>
      {!settings.confirmedAt && (
        <p role="status" className="rounded-md border border-primary/40 bg-muted p-3 text-sm">
          Periksa isian ini lalu simpan sekali agar transkrip bisa diunduh.
        </p>
      )}
      <FormProvider {...form}>
        <form noValidate className="flex flex-col gap-6" onSubmit={form.handleSubmit(submit)}>
          <section className="flex flex-col gap-3 rounded-lg border p-4" aria-labelledby="pengaturan-kelulusan">
            <h2 id="pengaturan-kelulusan" className="font-medium">Dokumen kelulusan</h2>
            <FieldGroup>
              {TEXT_FIELDS.map(([name, label]) => (
                <TextField key={name} name={name} label={label} required />
              ))}
            </FieldGroup>
          </section>
          <section className="flex flex-col gap-3 rounded-lg border p-4" aria-labelledby="pengaturan-nomor">
            <h2 id="pengaturan-nomor" className="font-medium">Nomor sertifikat</h2>
            <FieldGroup>
              <TextField name="nextCertificateNumber" label="Nomor sertifikat berikutnya" required numeric mono hint="Nomor berikutnya yang dipakai saat transkrip pertama kali diunduh" />
            </FieldGroup>
          </section>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end">
            <Button type="submit" disabled={save.isPending}>
              Simpan
            </Button>
          </div>
        </form>
      </FormProvider>
    </div>
  )
}
