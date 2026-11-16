import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { formatTanggal, todayWita } from '@/lib/format'
import { LEVEL_LABELS, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { type StatusInput, type StatusValues, statusOptions, statusSchemaFor, studentPatch } from '@/lib/student-form'
import { SelectField } from './select-field'
import { TextField } from './student-fields'
import type { Student } from './student-table'
import { placeError, useStudentPatch } from './use-student-patch'

const FIELDS = ['status', 'statusSince', 'statusReason'] as const

const NOTES: Record<string, string> = {
  in_house: 'Mahasiswa In house bisa mulai magang dari halaman Magang.',
  training: 'Training selesai dengan unggah laporan akhir, setelah biaya kuliah lunas.',
  cuti: 'Cuti disimpan dengan alasannya. Selama Cuti, mahasiswa tidak bisa mulai magang atau diluluskan.',
  keluar: 'Mahasiswa Keluar tidak bisa masuk aplikasi lagi.',
}

// Cuti and Keluar are saved with their reason; the other statuses have none
const toApi = (v: StatusInput) => ({
  status: v.status,
  statusSince: v.statusSince || undefined,
  statusReason: (v.status === 'cuti' || v.status === 'keluar') && v.statusReason.trim() ? v.statusReason.trim() : undefined,
})

// Changes the status, or only corrects its Sejak and Alasan
export function StatusDialog({ student, onDone, onClose }: { student: Student; onDone: () => void; onClose: () => void }) {
  const [defaults] = useState<StatusInput>(() => ({ status: student.status as StatusInput['status'], statusSince: student.statusSince ?? '', statusReason: student.statusReason ?? '' }))
  const form = useForm<StatusInput, unknown, StatusValues>({
    resolver: zodResolver(statusSchemaFor({ status: student.status, statusSince: student.statusSince ?? '' })),
    defaultValues: defaults,
  })
  const patch = useStudentPatch(student.id)
  const [error, setError] = useState<string>()
  const watched = useWatch({ control: form.control })
  const status = watched.status ?? defaults.status
  const away = status === 'cuti' || status === 'keluar'
  const options = statusOptions(student)
  const body = studentPatch(toApi(defaults), toApi({ ...defaults, ...watched }))
  const changed = 'status' in body

  // A new status begins today with its own reason; picking the old one again puts its day and reason back
  const statusChanged = () => {
    const back = form.getValues('status') === student.status
    form.setValue('statusSince', back ? defaults.statusSince : todayWita())
    form.setValue('statusReason', back ? defaults.statusReason : '')
  }
  const submit = async (v: StatusValues) => {
    setError(undefined)
    const sent = studentPatch(toApi(defaults), toApi(v))
    try {
      await patch.mutateAsync(sent)
      toast.success('status' in sent ? `${student.name} sekarang ${STUDENT_STATUS_LABELS[v.status]}` : `Status ${student.name} disimpan`)
      onDone()
    } catch (e) {
      setError(placeError(e, form, FIELDS))
    }
  }
  const label = STUDENT_STATUS_LABELS[student.status as keyof typeof STUDENT_STATUS_LABELS]
  return (
    <Dialog open onOpenChange={(open) => !open && !patch.isPending && onClose()}>
      <DialogContent
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          form.setFocus('status')
        }}
      >
        <DialogHeader>
          <DialogTitle>Ubah status perkuliahan</DialogTitle>
          <DialogDescription>
            {student.name} · {LEVEL_LABELS[student.level]} {student.jurusan.code} · sekarang {label}
            {student.statusSince && ` sejak ${formatTanggal(student.statusSince)}`}
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form}>
          <form id="status-form" noValidate onSubmit={form.handleSubmit(submit)}>
            <FieldGroup>
              <SelectField control={form.control} name="status" label="Status perkuliahan" options={options.map((s) => ({ value: s, label: STUDENT_STATUS_LABELS[s] }))} onChange={statusChanged} required />
              {!options.includes('training') && (
                <p className="text-sm text-muted-foreground">
                  Training perlu tempat OJT dan dosen pembimbing. Isi di kartu Magang, atau mulai magang dari halaman{' '}
                  <Link to="/manajemen/magang" search={{ view: 'in_house' }} className="underline underline-offset-4">
                    Magang
                  </Link>
                  .
                </p>
              )}
              {away && <TextField name="statusReason" label={`Alasan ${STUDENT_STATUS_LABELS[status].toLowerCase()}`} required />}
              <TextField name="statusSince" label="Sejak" type="date" min="2000-01-01" max={todayWita()} hint="Hari ini atau sebelumnya: status dicatat pada hari mulainya" />
              {NOTES[status] && <p className="text-sm text-muted-foreground">{NOTES[status]}</p>}
            </FieldGroup>
          </form>
        </FormProvider>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={patch.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="status-form" disabled={patch.isPending || Object.keys(body).length === 0}>
            {changed ? `Ubah ke ${STUDENT_STATUS_LABELS[status]}` : 'Simpan'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
