import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { FileInput } from '@/components/file-input'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { laporanErrorField } from '@/lib/graduation'
import { afterUndoTugasAkhir } from '@/lib/magang'
import { LEVEL_LABELS } from '@/lib/labels'
import { refreshStudentViews } from '@/lib/student-views'

type Student = components['schemas']['StudentSummary']
type Errors = Partial<Record<'student' | 'file' | 'returnedOn' | 'general', string>>

/**
 * Unggah tugas akhir (D3, SPI 2026-12-01), the laporan upload's twin for one student opened from their row or card: the
 * PDF goes to Google Drive and the student moves to Laporan diterima. There is no preview: the API's refusal (magang not
 * passed yet, not In house) sits next to the field it is about.
 */
export function TugasAkhirDialog({ student: s, onClose }: { student: Student; onClose: () => void }) {
  const qc = useQueryClient()
  // Magang page rows carry no tugasAkhir; a D3 at Laporan diterima has its tugas akhir in (entry-actions' hasTa)
  const replacing = !!s.tugasAkhir?.document || s.magang.state === 'menunggu_lunas'
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<Errors>({})
  const upload = useMutation({
    mutationFn: async (f: File) =>
      unwrap(
        await api.POST('/api/magang/tugas-akhir', {
          body: { studentProfileId: s.id, file: f as unknown as string },
          bodySerializer: () => {
            const fd = new FormData()
            fd.append('studentProfileId', s.id)
            fd.append('file', f)
            return fd
          },
        }),
      ),
    onSuccess: (r) => {
      toast.success(r.outcome === 'ganti_file' ? `Tugas akhir ${s.name} diganti` : `Tugas akhir ${s.name} diterima`)
      refreshStudentViews(qc)
      onClose()
    },
    onError: (e) => setErrors({ [laporanErrorField(e instanceof ApiError ? e.code : '')]: e.message }),
  })

  return (
    // Closing would not stop an upload under way, and the tugas akhir would still be saved
    <Dialog open onOpenChange={(open) => !open && !upload.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{replacing ? 'Ganti file tugas akhir' : 'Unggah tugas akhir'}</DialogTitle>
          <DialogDescription>
            {replacing
              ? `File baru menggantikan file tugas akhir ${s.name} sebelumnya; file lama dipindah ke sampah Google Drive. Tanggal diterima dan nilainya tidak berubah.${s.status === 'lulus' ? '' : ' Bila tugas akhirnya diuji ulang, isi nilai yang baru lewat Isi nilai.'}`
              : 'Tugas akhir yang sudah disahkan, PDF maksimal 10 MB, disimpan di Google Drive.'}
          </DialogDescription>
        </DialogHeader>
        <Field data-invalid={!!errors.student}>
          <FieldLabel htmlFor="student">Mahasiswa</FieldLabel>
          <div id="student" className="rounded-md border px-3 py-2 text-sm wrap-break-word">
            <span className="font-mono">{s.nim}</span> · {s.name}
            <div className="text-xs text-muted-foreground">
              {s.jurusan.code} {LEVEL_LABELS[s.level]} · {s.angkatan}
            </div>
          </div>
          <FieldError errors={errors.student ? [{ message: errors.student }] : []} />
        </Field>
        <Field data-invalid={!!errors.file}>
          <FieldLabel htmlFor="tugas-akhir">File tugas akhir (PDF)</FieldLabel>
          <FileInput
            id="tugas-akhir"
            accept=".pdf,application/pdf"
            file={file}
            disabled={upload.isPending}
            onChange={(f) => {
              setFile(f)
              setErrors({})
            }}
          />
          <FieldError errors={errors.file ? [{ message: errors.file }] : []} />
        </Field>
        {(errors.general ?? errors.returnedOn) && (
          <p role="alert" className="text-sm wrap-break-word text-destructive">
            {errors.general ?? errors.returnedOn}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={upload.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="button" disabled={!file || upload.isPending} onClick={() => file && upload.mutate(file)}>
            {upload.isPending ? 'Mengunggah…' : replacing ? 'Ganti file' : 'Unggah tugas akhir'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Urungkan unggah tugas akhir: the document goes to the Drive bin, the dosen picked to grade it stay. The API refuses while a nilai tugas akhir stands and says so. */
export function UndoTugasAkhirDialog({ student: s, onClose }: { student: Student; onClose: () => void }) {
  const qc = useQueryClient()
  const undo = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/magang/tugas-akhir/undo', { body: { studentProfileId: s.id } })),
    onSuccess: () => {
      toast.success(`Unggah tugas akhir ${s.name} diurungkan`)
      refreshStudentViews(qc)
      onClose()
    },
  })
  return (
    <Dialog open onOpenChange={(open) => !open && !undo.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Urungkan unggah tugas akhir?</DialogTitle>
          <DialogDescription>
            Tugas akhir {s.name} dipindah ke sampah Google Drive; dosen penilai yang sudah dipilih tetap. {afterUndoTugasAkhir(s.name, s.magang.ujianLaporan.average)}
          </DialogDescription>
        </DialogHeader>
        {undo.error && (
          <p role="alert" className="text-sm wrap-break-word text-destructive">
            {undo.error.message}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={undo.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button type="button" variant="destructive" disabled={undo.isPending} onClick={() => undo.mutate()}>
            Urungkan unggah tugas akhir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
