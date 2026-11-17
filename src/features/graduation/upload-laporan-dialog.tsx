import { Link } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { FileInput } from '@/components/file-input'
import { formatRupiah } from '@/lib/format'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { LEVEL_LABELS, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { paymentState } from '@/lib/payment'

type Student = components['schemas']['StudentSummary']

/** "+ Unggah laporan": pick the student (jurusan, program and tahun masuk tell namesakes apart), then the approved PDF.
 * With `student` (opened from the record) the student is fixed; without `openRoundName` the round is not known here. */
export function UploadLaporanDialog({ openRoundName, student: fixed, onClose, onUploaded }: { openRoundName?: string | null; student?: Student; onClose: () => void; onUploaded: () => void }) {
  const [text, setText] = useState('')
  const [picked, setStudent] = useState<Student | null>(null)
  const student = fixed ?? picked
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string>()
  const search = text.trim()
  // Say before uploading that a laporan is replaced; for a graduate only the file changes
  const graduated = student?.graduation?.status === 'sudah_diwisuda'
  // A first laporan makes the student Lulus, which takes a magang (under way, or finished and back In house) and biaya
  // kuliah lunas (a graduate with no wisuda record, from old data, is past both)
  const first = !!student && !student.graduation && student.status !== 'lulus'
  // Also a Cuti, Keluar or Naik program entry, which the API refuses as not studying rather than for the magang
  const noMagang = first && !(student.status === 'training' || student.magang.state === 'menunggu_laporan')
  const unpaid = first && !noMagang && paymentState(student) !== 'lunas'
  const replacing = !!student?.graduation && !graduated && student.graduation.status !== 'dikeluarkan'
  const done = (c: { name: string; status: string }) =>
    c.status === 'sudah_diwisuda'
      ? `Laporan ${c.name} diganti`
      : c.status === 'menunggu'
        ? `Laporan ${c.name} diunggah; menunggu gelombang berikutnya`
        : `Laporan ${c.name} diunggah; masuk ${openRoundName === undefined ? 'gelombang yang terbuka' : (openRoundName ?? 'gelombang ini')}`
  const found = useQuery({
    queryKey: ['students', 'laporan-search', search],
    enabled: search.length >= 2 && !student,
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query: { search, pageSize: 8 } } })),
  })
  const upload = useMutation({
    mutationFn: async ({ s, f }: { s: Student; f: File }) =>
      unwrap(
        await api.POST('/api/graduation-candidates', {
          body: { studentProfileId: s.id, file: f as unknown as string },
          bodySerializer: () => {
            const fd = new FormData()
            fd.append('studentProfileId', s.id)
            fd.append('file', f)
            return fd
          },
        }),
      ),
    onSuccess: (c) => {
      toast.success(done(c))
      onUploaded()
      onClose()
    },
    onError: (e) => setError(e.message),
  })
  return (
    // Closing would not stop an upload under way, and the student would still become Lulus
    <Dialog open onOpenChange={(open) => !open && !upload.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Unggah laporan akhir</DialogTitle>
          <DialogDescription>
            {/* The upload's main effect, said first: it is what makes the student Lulus */}
            {(!student || first) && 'Mengunggah laporan akhir menjadikan mahasiswa Lulus dan Bisa wisuda. '}
            Laporan yang sudah disahkan, PDF maksimal 10 MB, disimpan di Google Drive. {openRoundName === undefined
              ? 'Mahasiswa masuk gelombang yang terbuka bila batas bayarnya belum lewat, atau menunggu gelombang berikutnya.'
              : openRoundName
                ? `Mahasiswa masuk ${openRoundName} bila batas bayarnya belum lewat.`
                : 'Belum ada gelombang terbuka, jadi mahasiswa menunggu gelombang berikutnya.'}
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="student">Mahasiswa</FieldLabel>
          {student ? (
            <>
              <div className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
                <span>
                  <span className="font-mono">{student.nim}</span> · {student.name} · {student.jurusan.code} {LEVEL_LABELS[student.level]}
                </span>
                {!fixed && (
                  <span className="flex items-center">
                    <Link to="/manajemen/mahasiswa/$id" params={{ id: student.id }} search={{}} className="text-xs underline">
                      Buka halaman mahasiswa
                    </Link>
                    <Button type="button" variant="link" size="sm" onClick={() => setStudent(null)}>
                      Ganti
                    </Button>
                  </span>
                )}
              </div>
              {/* The API's own MAGANG_REQUIRED and NOT_STUDYING words */}
              {noMagang && (
                <FieldDescription className="text-destructive">
                  {student.status === 'in_house'
                    ? 'Mahasiswa ini belum magang, atau magangnya berhenti. Mulai magang dulu dengan tanggal Mulai yang sebenarnya, lalu catat Selesai magang.'
                    : 'Hanya mahasiswa Training, atau In house yang magangnya sudah selesai, yang bisa diluluskan.'}
                </FieldDescription>
              )}
              {unpaid && (
                <FieldDescription className="text-destructive">
                  {{
                    tidak_tersedia: 'Data pembayaran mahasiswa ini tidak ada di kasir, jadi belum bisa diluluskan.',
                    belum_diisi: 'Total bayar mahasiswa ini belum diisi di kasir, jadi belum bisa diluluskan.',
                    belum_lunas: `Menurut data kasir terakhir, biaya kuliah belum lunas (sisa ${formatRupiah(student.outstandingBalance ?? 0)}).`,
                    lunas: '',
                  }[paymentState(student)]}{' '}
                  Saat diunggah, sistem memeriksa kasir lagi.
                </FieldDescription>
              )}
              {graduated && <FieldDescription className="text-amber-700 dark:text-amber-400">Mahasiswa ini sudah diwisuda. File baru hanya menggantikan laporannya, status wisudanya tidak berubah. File lama dipindah ke sampah Google Drive.</FieldDescription>}
              {replacing && <FieldDescription className="text-amber-700 dark:text-amber-400">Sudah ada laporan. File baru menggantikannya, dan yang lama dipindah ke sampah Google Drive.</FieldDescription>}
            </>
          ) : (
            <>
              <Input id="student" autoFocus placeholder="Cari NIM atau nama" value={text} onChange={(e) => setText(e.target.value)} />
              {found.data && (
                <ul className="max-h-56 overflow-y-auto rounded-md border text-sm">
                  {found.data.items.length === 0 && <li className="px-3 py-2 text-muted-foreground">Tidak ada mahasiswa yang cocok</li>}
                  {found.data.items.map((s) => (
                    <li key={s.id}>
                      <button type="button" className="w-full px-3 py-2 text-left hover:bg-muted" onClick={() => setStudent(s)}>
                        <span className="font-mono">{s.nim}</span> · {s.name}
                        <div className="text-xs text-muted-foreground">
                          {s.jurusan.code} {LEVEL_LABELS[s.level]} · {s.intakeYear} · {STUDENT_STATUS_LABELS[s.status]}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Field>
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor="laporan">File laporan (PDF)</FieldLabel>
          <FileInput
            id="laporan"
            accept=".pdf,application/pdf"
            file={file}
            disabled={upload.isPending}
            onChange={(f) => {
              setFile(f)
              setError(undefined)
            }}
          />
          {error && <FieldDescription className="text-destructive">{error}</FieldDescription>}
        </Field>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={upload.isPending} onClick={onClose}>
            Batal
          </Button>
          {/* Not held back by unpaid: the API reads kasir first, so a payment from the last 15 minutes still counts, and it refuses before Drive */}
          <Button type="button" disabled={!student || !file || noMagang || upload.isPending} onClick={() => student && file && upload.mutate({ s: student, f: file })}>
            {upload.isPending ? 'Mengunggah…' : 'Unggah'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
