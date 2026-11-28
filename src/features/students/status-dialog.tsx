import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { magangActions } from '@/lib/entry-actions'
import type { StudentHistory } from '@/lib/magang'
import { formatTanggal, todayWita } from '@/lib/format'
import { LEVEL_LABELS, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { type StatusInput, type StatusValues, statusBody, statusOptions, statusSchema } from '@/lib/student-form'
import { SelectField } from './select-field'
import { TextField } from './student-fields'
import type { Student } from './student-table'
import { placeError, useStudentPatch } from './use-student-patch'

const FIELDS = ['status', 'statusSince', 'statusReason'] as const

const NOTES: Record<string, string> = {
  training: 'Bila tinggal laporan akhirnya, magang bisa langsung diakhiri dengan unggah laporan akhir; tanggal kembalinya ikut dicatat.',
  in_house: 'Ia langsung ikut lagi kelas kuliah di kelasnya semester ini.',
  cuti: 'Cuti disimpan dengan alasannya. Namanya tetap di kelas kuliah semester ini dengan tanda, tetapi tidak dihitung; magang yang sedang berjalan berakhir sebagai Berhenti. Selama Cuti, mahasiswa tidak bisa mulai magang atau diluluskan.',
  keluar: 'Mahasiswa Keluar tidak bisa masuk aplikasi lagi. Namanya tetap di kelas kuliah semester ini dengan tanda, tetapi tidak dihitung; magang yang sedang berjalan berakhir sebagai Berhenti.',
}

// Changes the status, or only corrects its Sejak and Alasan
export function StatusDialog({ student, magangUndo, period, onDone, onClose }: { student: Student; magangUndo: StudentHistory['magangUndo']; period?: Pick<StudentHistory['periods'][number], 'editable'>; onDone: () => void; onClose: () => void }) {
  const [defaults] = useState<StatusInput>(() => ({ status: student.status as StatusInput['status'], statusSince: student.statusSince ?? '', statusReason: student.statusReason ?? '' }))
  const form = useForm<StatusInput, unknown, StatusValues>({
    resolver: zodResolver(statusSchema),
    defaultValues: defaults,
  })
  const patch = useStudentPatch(student)
  const [error, setError] = useState<string>()
  const watched = useWatch({ control: form.control })
  const status = watched.status ?? defaults.status
  const away = status === 'cuti' || status === 'keluar'
  // The current status stays in the list so the select can show it, even when it can't be picked again (Training)
  const options = statusOptions(student)
  const shown = options.includes(student.status as StatusInput['status']) ? options : [student.status as StatusInput['status'], ...options]
  const body = statusBody(defaults, { ...defaults, ...watched })
  const changed = 'status' in body
  // A day a magang step set (Training from Mulai magang, In house from Kembali) has one owner: Perbaiki under Magang
  const sinceOwnedByMagang = !changed && period?.editable === false
  const tempat = student.ojtPartner?.name ?? 'tempat magang'
  const dirty = Object.keys(body).length > 0

  // A new status begins today with its own reason; picking the old one again puts its day and reason back
  const statusChanged = () => {
    const back = form.getValues('status') === student.status
    form.setValue('statusSince', back ? defaults.statusSince : todayWita())
    form.setValue('statusReason', back ? defaults.statusReason : '')
  }
  const submit = async (v: StatusValues) => {
    setError(undefined)
    const sent = statusBody(defaults, v)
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
        // A typed Alasan isn't thrown away by a stray click or Escape; Batal is the way out
        onInteractOutside={(e) => (dirty || patch.isPending) && e.preventDefault()}
        onEscapeKeyDown={(e) => (dirty || patch.isPending) && e.preventDefault()}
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
              <SelectField control={form.control} name="status" label="Status perkuliahan" options={shown.map((s) => ({ value: s, label: STUDENT_STATUS_LABELS[s] }))} onChange={statusChanged} required />
              {/* Only where the Magang card offers it: not while waiting for a laporan (owner, 2026-11-19) */}
              {magangActions(student).some((a) => a.action === 'start') && <p className="text-sm text-muted-foreground">Status Magang dimulai dengan Mulai magang di bagian Magang.</p>}
              {student.status === 'training' && <p className="text-sm text-muted-foreground">Sudah kembali? Pakai Kembali dari tempat magang di bagian Magang.</p>}
              {(student.status === 'cuti' || student.status === 'keluar') && magangUndo === 'berhenti' && <p className="text-sm text-muted-foreground">Mau magang lagi? Pakai Urungkan berhenti di bagian Magang.</p>}
              {student.status === 'training' && away && <p className="text-sm font-medium">Magang di {tempat} ikut berhenti pada tanggal ini.</p>}
              {away && <TextField name="statusReason" label={`Alasan ${STUDENT_STATUS_LABELS[status].toLowerCase()}`} required />}
              {sinceOwnedByMagang ? (
                <div className="text-sm">
                  <div className="text-muted-foreground">Sejak</div>
                  <div>{student.statusSince ? formatTanggal(student.statusSince) : '–'}</div>
                  <p className="text-muted-foreground">Ubah lewat Perbaiki di bagian Magang.</p>
                </div>
              ) : (
                <TextField name="statusSince" label="Sejak" type="date" min="2000-01-01" max={todayWita()} hint="Hari ini atau sebelumnya: status dicatat pada hari mulainya" />
              )}
              {NOTES[status] && (status !== 'in_house' || student.status !== 'in_house') && <p className="text-sm text-muted-foreground">{NOTES[status]}</p>}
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
          <Button type="submit" form="status-form" disabled={patch.isPending || !dirty}>
            {changed ? `Ubah ke ${STUDENT_STATUS_LABELS[status]}` : 'Perbaiki status'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
