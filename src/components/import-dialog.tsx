import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FileInput } from '@/components/file-input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap, formData } from '@/lib/api/client'
import type { components, paths } from '@/lib/api/schema'
import { downloadBlob } from '@/lib/download'
import { importErrors } from '@/lib/import-errors'

// Impor Pegawai alone answers with a file: the accounts it made and their first kata sandi, shown nowhere else
const ACCOUNTS_IMPORT = '/api/employees/import'
// Only the API's real import routes, those of one kelas kuliah ({id}) aside: a renamed or removed one fails the build instead of a click
type ImportPath = Exclude<Extract<keyof paths, `/api/${string}/import`>, `${string}{${string}`>
type TemplatePath = Exclude<Extract<keyof paths, `/api/${string}/import-template`>, `${string}{${string}`>
type ImportSummary = components['schemas']['ImportSummary']

type Props = {
  title: string
  templatePath: TemplatePath
  templateFilename: string
  successNoun?: string
  onImported: () => void
  onClose: () => void
} & (
  | { importPath: typeof ACCOUNTS_IMPORT; accountsFilename: string }
  | { importPath: Exclude<ImportPath, typeof ACCOUNTS_IMPORT>; accountsFilename?: undefined }
)

// The API's types call a file in a form a string
const fileForm = (f: File) => ({ body: { file: f as unknown as string }, bodySerializer: formData })

// Two steps, since an import can't be undone: the file is checked first and nothing is saved until staff confirm the count
export function ImportDialog({ title, templatePath, importPath, templateFilename, accountsFilename, successNoun = 'data', onImported, onClose }: Props) {
  const [file, setFile] = useState<File | null>(null)
  // The file that was checked. FileInput holds its bytes in memory, so the import sends exactly those even if the file on disk is edited meanwhile
  const [checked, setChecked] = useState<{ file: File; count: number; preview?: string[]; warnings?: string[] } | null>(null)
  const [inputKey, setInputKey] = useState(0)
  const [accounts, setAccounts] = useState<{ file: Blob; name: string } | null>(null)

  const template = useMutation({
    mutationFn: async () => unwrap(await api.GET(templatePath, { parseAs: 'blob' })),
    onSuccess: (blob) => downloadBlob(blob, templateFilename),
    onError: (e) => toast.error(e.message),
  })

  // A failure throws the picked file away. A fresh input too: Chrome refuses to resend a file edited on disk, and re-picking the same path fires no change
  const failed = (e: Error) => {
    // IMPORT_INVALID is shown in the table below instead.
    if (!importErrors(e)) toast.error(e.message)
    setFile(null)
    setChecked(null)
    setInputKey((k) => k + 1)
  }

  const check = useMutation({
    mutationFn: async (f: File) => {
      const { imported, preview, warnings }: ImportSummary = unwrap(await api.POST(importPath, { params: { query: { dryRun: '1' } }, ...fileForm(f) }))
      return { file: f, count: imported, preview, warnings }
    },
    onSuccess: setChecked,
    onError: failed,
  })

  const upload = useMutation({
    mutationFn: async (f: File) => {
      if (importPath === ACCOUNTS_IMPORT) return { accounts: { file: unwrap(await api.POST(importPath, { ...fileForm(f), parseAs: 'blob' })), name: accountsFilename } }
      const { imported }: ImportSummary = unwrap(await api.POST(importPath, fileForm(f)))
      return { imported }
    },
    onSuccess: (r) => {
      onImported()
      if (r.accounts) {
        downloadBlob(r.accounts.file, r.accounts.name)
        return setAccounts(r.accounts)
      }
      toast.success(`${r.imported} ${successNoun} diimpor`)
      onClose()
    },
    onError: failed,
  })

  const busy = check.isPending || upload.isPending
  const rows = importErrors(check.error ?? upload.error)

  if (accounts) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent showCloseButton={false} onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              Akun dibuat. File berisi akun dan kata sandi sementara sudah diunduh. Kata sandi tidak dapat ditampilkan lagi setelah dialog
              ini ditutup.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => downloadBlob(accounts.file, accounts.name)}>
              Unduh Lagi
            </Button>
            <Button onClick={onClose}>Tutup</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent showCloseButton={!busy} onInteractOutside={(e) => busy && e.preventDefault()} onEscapeKeyDown={(e) => busy && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Ikuti langkah berikut:
          </DialogDescription>
          <ol className="list-decimal pl-5 text-sm">
            <li>Unduh template.</li>
            <li>Isi sheet Data (penjelasan tiap kolom ada di sheet Petunjuk).</li>
            <li>Pilih file, lalu Periksa File: belum ada yang disimpan.</li>
            <li>Impor: semua baris masuk, atau tidak ada sama sekali bila satu baris salah.</li>
          </ol>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <Button variant="outline" className="self-start" disabled={template.isPending} onClick={() => template.mutate()}>
            Unduh Template
          </Button>
          <FileInput
            key={inputKey}
            id="import-file"
            label="File impor"
            accept=".xlsx,.csv"
            file={file}
            disabled={busy}
            onChange={(f) => {
              setFile(f)
              setChecked(null)
              check.reset()
              upload.reset()
            }}
          />
          {checked && (
            <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
              File sudah diperiksa dan tidak ada yang salah: <span className="font-medium">{checked.count} {successNoun}</span> siap diimpor dari {checked.file.name}. Belum
              ada yang disimpan. Impor tidak bisa dibatalkan, jadi pastikan ini file yang benar.
              {/* Who would go in, so the right file can be told from the wrong one before the import */}
              {checked.preview && checked.preview.length > 0 && (
                <span className="mt-2 block">
                  {checked.preview.slice(0, 10).join(', ')}
                  {checked.preview.length > 10 && `, dan ${checked.preview.length - 10} lainnya`}.
                </span>
              )}
            </p>
          )}
          {checked?.warnings && checked.warnings.length > 0 && (
            <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
              <p className="font-medium">Perhatian (impor tetap bisa dilanjutkan):</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 wrap-break-word">
                {checked.warnings.slice(0, 10).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
              {checked.warnings.length > 10 && <p className="mt-1">dan {checked.warnings.length - 10} lainnya</p>}
            </div>
          )}
          {rows && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-destructive">Tidak ada data yang disimpan. Perbaiki baris berikut lalu unggah ulang.</p>
              <div className="max-h-64 overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Baris</TableHead>
                      <TableHead>Kolom</TableHead>
                      <TableHead>Pesan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((r, i) => (
                      <TableRow key={i}>
                        <TableCell>{r.row === 0 ? '-' : r.row}</TableCell>
                        <TableCell>{r.column ?? '-'}</TableCell>
                        <TableCell>{r.message}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Batal
          </Button>
          {checked ? (
            <Button disabled={busy} onClick={() => upload.mutate(checked.file)}>
              {upload.isPending ? 'Mengimpor…' : `Impor ${checked.count} ${successNoun}`}
            </Button>
          ) : (
            <Button disabled={!file || busy} onClick={() => file && check.mutate(file)}>
              {check.isPending ? 'Memeriksa…' : 'Periksa File'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
