import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { UnsavedChangesGuard } from '@/components/unsaved-changes'
import { TextField } from '@/features/students/student-fields'
import { placeError } from '@/features/students/use-student-patch'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatTanggal } from '@/lib/format'
import { GENDER_LABELS, LEVEL_LABELS } from '@/lib/labels'
import { type MyDataDiriInput, type MyDataDiriValues, myDataDiriConflict, myDataDiriSchema } from '@/lib/student-form'
import { useMyDataDiri } from './use-my'

type MyDataDiri = components['schemas']['MyDataDiri']
const FIELDS = Object.keys(myDataDiriSchema.shape)

/**
 * Data diri (SAK-10): the student's own No HP, Alamat and kontak darurat, saved at once; the rest is shown for reference, as
 * Bagian Akademik changes it (SAK-9).
 */
export function DataDiriPage() {
  // Not reloaded on focus or reconnect: a new version starts the form afresh, over what was typed. The save checks the
  // version, so a change made meanwhile is still found
  const { data, isLoading } = useMyDataDiri({ refetchOnWindowFocus: false, refetchOnReconnect: false })
  // Kept here, as the form remounts with the reloaded record after a refused save
  const [conflict, setConflict] = useState<string>()
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat data diri.</p>
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-xl font-semibold">Data diri</h1>
      <section className="flex flex-col gap-2">
        <dl className="divide-y rounded-md border text-sm">
          {reference(data).map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:gap-3">
              <dt className="text-muted-foreground sm:w-40 sm:shrink-0">{label}</dt>
              <dd className="min-w-0 wrap-break-word">{value ?? <span className="text-muted-foreground">Belum diisi</span>}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">Ada yang keliru di atas? Hubungi Bagian Akademik untuk mengubahnya.</p>
      </section>
      {conflict && (
        <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
          {conflict}
        </p>
      )}
      {/* Keyed by version, so a save or a refetch starts the form from what is stored */}
      <DataDiriForm key={data.version} data={data} onConflict={setConflict} />
      {/* What SPI keeps and why, the kontak darurat included (SAK-103); a new tab, so an unsaved form isn't lost */}
      <p className="text-sm text-muted-foreground">
        Data ini dipakai sesuai{' '}
        <a href="/privasi.html" target="_blank" rel="noopener" className="underline underline-offset-4">
          Kebijakan Privasi SPI Portal
        </a>
        .
      </p>
    </div>
  )
}

const reference = (d: MyDataDiri): [string, string | null][] => [
  ['Nama lengkap', d.name],
  ['NIM', d.nim],
  ['NIK', d.nik],
  ['Gender', GENDER_LABELS[d.gender]],
  ['Tempat, tanggal lahir', d.birthPlace || d.birthDate ? [d.birthPlace, d.birthDate && formatTanggal(d.birthDate)].filter(Boolean).join(', ') : null],
  ['Email', d.email],
  ['Program', `${LEVEL_LABELS[d.level]} ${d.jurusan.name}`],
  ['Kelas', d.kelas],
]

function DataDiriForm({ data, onConflict }: { data: MyDataDiri; onConflict: (message: string | undefined) => void }) {
  const qc = useQueryClient()
  const form = useForm<MyDataDiriInput, unknown, MyDataDiriValues>({
    resolver: zodResolver(myDataDiriSchema),
    defaultValues: { phone: data.phone ?? '', address: data.address ?? '', emergencyName: data.emergencyName ?? '', emergencyRelation: data.emergencyRelation ?? '', emergencyPhone: data.emergencyPhone ?? '' },
  })
  const [error, setError] = useState<string>()
  const save = useMutation({
    mutationFn: async (v: MyDataDiriValues) =>
      unwrap(await api.PATCH('/api/me/data-diri', { body: { phone: v.phone, address: v.address, emergencyName: v.emergencyName, emergencyRelation: v.emergencyRelation, emergencyPhone: v.emergencyPhone, version: data.version } })),
    onSuccess: (saved) => qc.setQueryData(['my-data-diri'], saved),
  })
  const submit = async (v: MyDataDiriValues) => {
    setError(undefined)
    try {
      await save.mutateAsync(v)
      onConflict(undefined)
      toast.success('Data diri disimpan')
    } catch (e) {
      const conflict = myDataDiriConflict(e)
      if (!conflict) return setError(placeError(e, form, FIELDS))
      // Bagian Akademik changed it since: reload, which remounts this form with what is stored now
      onConflict(conflict)
      await qc.invalidateQueries({ queryKey: ['my-data-diri'] })
    }
  }
  return (
    <FormProvider {...form}>
      <UnsavedChangesGuard when={form.formState.isDirty} saving={save.isPending} />
      <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
        <TextField name="phone" label="No HP" required tel />
        <TextField name="address" label="Alamat" multiline hint="Boleh kosong" />
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-1 font-medium">Kontak darurat</legend>
          <p className="text-sm text-muted-foreground">Orang yang bisa SPI hubungi saat darurat kalau Anda tidak bisa dihubungi. Boleh kosong; kalau diisi, isi ketiganya.</p>
          <TextField name="emergencyName" label="Nama" />
          <TextField name="emergencyRelation" label="Hubungan" hint="Contoh: Ibu, Kakak, Paman, Teman kos" />
          <TextField name="emergencyPhone" label="No HP" tel />
        </fieldset>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Menyimpan...' : 'Simpan'}
          </Button>
        </div>
      </form>
    </FormProvider>
  )
}
