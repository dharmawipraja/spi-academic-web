import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FileInput } from '@/components/file-input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import type { components, paths } from '@/lib/api/schema'
import { downloadBlob } from '@/lib/download'
import { importErrors } from '@/lib/import-errors'

// Only the API's real import routes: a renamed or removed one fails the build instead of a click
type ImportPath = Extract<keyof paths, `/api/${string}/import`>
type TemplatePath = Extract<keyof paths, `/api/${string}/import-template`>
type ImportSummary = components['schemas']['ImportSummary']

type Props = {
  title: string
  templatePath: TemplatePath
  importPath: ImportPath
  templateFilename: string
  accountsFilename?: string
  successNoun?: string
  onImported: () => void
  onClose: () => void
}

// The path is one of several, so the typed client is called through a loose signature; the paths and the answer are typed above.
type LooseClient = {
  GET: (path: string, init: object) => Promise<{ data?: unknown; error?: never; response: Response }>
  POST: (path: string, init: object) => Promise<{ data?: unknown; error?: never; response: Response }>
}
const client = api as unknown as LooseClient

// Two steps, since an import can't be undone: the file is checked first and nothing is saved until staff confirm the count
export function ImportDialog({ title, templatePath, importPath, templateFilename, accountsFilename, successNoun = 'data', onImported, onClose }: Props) {
  const [file, setFile] = useState<File | null>(null)
  // The bytes that were checked, kept so the import sends exactly those even if the file on disk is edited meanwhile
  const [checked, setChecked] = useState<{ file: File; count: number; preview?: string[]; warnings?: string[] } | null>(null)
  const [inputKey, setInputKey] = useState(0)
  const [accounts, setAccounts] = useState<Blob | null>(null)

  const template = useMutation({
    mutationFn: async () => unwrap<Blob>((await client.GET(templatePath, { parseAs: 'blob' })) as never),
    onSuccess: (blob) => downloadBlob(blob, templateFilename),
    onError: (e) => toast.error(e.message),
  })

  const send = (f: File, init: object) =>
    client.POST(importPath, {
      body: { file: f },
      bodySerializer: () => {
        const fd = new FormData()
        fd.append('file', f)
        return fd
      },
      ...init,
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
      const copy = new File([await f.arrayBuffer()], f.name, { type: f.type })
      const { imported, preview, warnings } = unwrap<ImportSummary>((await send(copy, { params: { query: { dryRun: '1' } } })) as never)
      return { file: copy, count: imported, preview, warnings }
    },
    onSuccess: setChecked,
    onError: failed,
  })

  const upload = useMutation({
    mutationFn: async (f: File) => unwrap<unknown>((await send(f, accountsFilename ? { parseAs: 'blob' } : {})) as never),
    onSuccess: (data) => {
      if (accountsFilename) {
        downloadBlob(data as Blob, accountsFilename)
        setAccounts(data as Blob)
        onImported()
      } else {
        toast.success(`${(data as { imported: number }).imported} ${successNoun} diimpor`)
        onImported()
        onClose()
      }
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
            <Button variant="outline" onClick={() => downloadBlob(accounts, accountsFilename!)}>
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
