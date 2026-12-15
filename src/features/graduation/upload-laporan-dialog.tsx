import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { FileInput } from '@/components/file-input'
import { SearchPicker } from '@/components/search-picker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ApiError, api, unwrap } from '@/lib/api/client'
import { loadAll } from '@/lib/load-all'
import type { components } from '@/lib/api/schema'
import { todayWita } from '@/lib/format'
import { laporanButton, laporanErrorField, laporanPreviewLine } from '@/lib/graduation'
import { LEVEL_LABELS, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { dateError } from '@/lib/magang'
import { useDebounced } from '@/hooks/use-debounced'

type Student = components['schemas']['StudentSummary']
type Errors = Partial<Record<'student' | 'file' | 'returnedOn' | 'general', string>>

const studentHint = (s: Student) => `${s.jurusan.code} ${LEVEL_LABELS[s.level]} · ${s.angkatan} · ${STUDENT_STATUS_LABELS[s.status]}`

/**
 * Unggah laporan akhir (spec §6.8): pick the student by a server search (or `student` fixed, opened from a row), read what the
 * upload will do from the API's preview, add the PDF and, for a Training student, Tanggal kembali. The upload never makes
 * Lulus (the owner, 2026-11-28): the student waits for the nilai and Luluskan. With a laporan already in (a revised one, or
 * a Lulus student's) it is "Ganti laporan": only the file changes. A refusal sits next to the field it is about.
 */
export function UploadLaporanDialog({ student: fixed, onClose, onUploaded }: { student?: Student; onClose: () => void; onUploaded: () => void }) {
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<Student | null>(null)
  const student = fixed ?? picked
  const [file, setFile] = useState<File | null>(null)
  const [returnedOn, setReturnedOn] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  // Any change to the form clears the last refusal, so a retry is never blocked
  const clear = () => setErrors({})
  const search = useDebounced(text.trim())
  const today = todayWita()

  const found = useQuery({
    queryKey: ['students', 'laporan-search', search],
    enabled: !fixed,
    placeholderData: keepPreviousData,
    queryFn: () => loadAll(async (page) => unwrap(await api.GET('/api/students', { params: { query: { search: search || undefined, page, pageSize: 100 } } }))),
  })
  // The preview gives the upload's own refusals, so the line below is what the upload will do
  const preview = useQuery({
    queryKey: ['laporan-preview', student?.id],
    enabled: !!student,
    gcTime: 0,
    // Its refusal is shown under the student field
    meta: { errorToast: false },
    queryFn: async () => unwrap(await api.GET('/api/magang/laporan/preview', { params: { query: { studentProfileId: student!.id } } })),
  })
  const p = preview.data
  const replacing = p?.outcome === 'ganti_file'
  const dateProblem = returnedOn ? dateError(returnedOn, today) : undefined

  const upload = useMutation({
    mutationFn: async ({ s, f }: { s: Student; f: File }) =>
      unwrap(
        await api.POST('/api/magang/laporan', {
          body: { studentProfileId: s.id, file: f as unknown as string },
          bodySerializer: () => {
            const fd = new FormData()
            fd.append('studentProfileId', s.id)
            fd.append('file', f)
            if (p?.needsReturnDate && returnedOn) fd.append('returnedOn', returnedOn)
            return fd
          },
        }),
      ),
    onSuccess: (r, { s }) => {
      toast.success(laporanPreviewLine(s.name, r, s.level))
      onUploaded()
      onClose()
    },
    onError: (e) => setErrors({ [laporanErrorField(e instanceof ApiError ? e.code : '')]: e.message }),
  })
  const studentError = errors.student ?? (preview.error ? preview.error.message : undefined)
  // Only the preview's own refusal blocks; an upload error never does
  const canSend = !!student && !!file && !!p && !preview.error && !dateProblem && !upload.isPending

  return (
    // Closing would not stop an upload under way, and the laporan would still be saved
    <Dialog open onOpenChange={(open) => !open && !upload.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{replacing ? 'Ganti laporan' : 'Unggah laporan akhir'}</DialogTitle>
          <DialogDescription>
            {replacing && student
              ? `File baru menggantikan laporan ${student.name}; status dan nilainya tidak berubah, dan file lama dipindah ke sampah Google Drive.`
              : 'Laporan yang sudah disahkan, PDF maksimal 10 MB, disimpan di Google Drive.'}
          </DialogDescription>
        </DialogHeader>
        <Field data-invalid={!!studentError}>
          <FieldLabel htmlFor="student">Mahasiswa</FieldLabel>
          {fixed ? (
            <div id="student" className="rounded-md border px-3 py-2 text-sm wrap-break-word">
              <span className="font-mono">{fixed.nim}</span> · {fixed.name}
              <div className="text-xs text-muted-foreground">{studentHint(fixed)}</div>
            </div>
          ) : (
            <SearchPicker
              id="student"
              value={picked?.id ?? null}
              options={(found.data?.items ?? []).map((s) => ({ value: s.id, label: `${s.nim} · ${s.name}`, hint: studentHint(s) }))}
              placeholder="Cari NIM atau nama"
              searchPlaceholder="Ketik NIM atau nama"
              emptyText="Tidak ada mahasiswa yang cocok"
              onSearch={setText}
              onChange={(id) => {
                setPicked(found.data?.items.find((s) => s.id === id) ?? null)
                setErrors({})
              }}
            />
          )}
          <FieldError errors={studentError ? [{ message: studentError }] : []} />
          {student && p && !studentError && (
            <p role="status" className="text-sm font-medium wrap-break-word">
              {laporanPreviewLine(student.name, p, student.level)}
            </p>
          )}
        </Field>
        {p?.needsReturnDate && (
          <Field data-invalid={!!(errors.returnedOn ?? dateProblem)}>
            <FieldLabel htmlFor="returnedOn">Tanggal kembali</FieldLabel>
            <Input
              id="returnedOn"
              type="date"
              min="2000-01-01"
              max={today}
              value={returnedOn}
              disabled={upload.isPending}
              aria-invalid={!!(errors.returnedOn ?? dateProblem)}
              onChange={(e) => {
                setReturnedOn(e.target.value)
                clear()
              }}
            />
            <FieldDescription>Hari mahasiswa kembali dari tempat magang. Kosongkan bila kembali hari ini.</FieldDescription>
            <FieldError errors={errors.returnedOn ?? dateProblem ? [{ message: errors.returnedOn ?? dateProblem }] : []} />
          </Field>
        )}
        <Field data-invalid={!!errors.file}>
          <FieldLabel htmlFor="laporan">File laporan (PDF)</FieldLabel>
          <FileInput
            id="laporan"
            accept=".pdf,application/pdf"
            file={file}
            disabled={upload.isPending}
            onChange={(f) => {
              setFile(f)
              clear()
            }}
          />
          <FieldError errors={errors.file ? [{ message: errors.file }] : []} />
        </Field>
        {errors.general && (
          <p role="alert" className="text-sm wrap-break-word text-destructive">
            {errors.general}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={upload.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="button" disabled={!canSend} onClick={() => student && file && upload.mutate({ s: student, f: file })}>
            {upload.isPending ? 'Mengunggah…' : student ? laporanButton(p?.outcome ?? 'diterima') : 'Unggah laporan'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
