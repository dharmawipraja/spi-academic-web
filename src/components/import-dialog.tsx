import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, unwrap } from '@/lib/api/client'
import { downloadBlob } from '@/lib/download'
import { importErrors } from '@/lib/import-errors'

type Props = {
  title: string
  templatePath: string
  importPath: string
  templateFilename: string
  accountsFilename?: string
  successNoun?: string
  onImported: () => void
  onClose: () => void
}

// The paths are dynamic, so the typed client is called through a loose signature.
type LooseClient = {
  GET: (path: string, init: object) => Promise<{ data?: unknown; error?: never; response: Response }>
  POST: (path: string, init: object) => Promise<{ data?: unknown; error?: never; response: Response }>
}
const client = api as unknown as LooseClient

export function ImportDialog({ title, templatePath, importPath, templateFilename, accountsFilename, successNoun = 'data', onImported, onClose }: Props) {
  const [file, setFile] = useState<File | null>(null)
  // A fresh input after a failure: Chrome refuses to resend a file edited on disk, and re-picking the same path fires no change
  const [inputKey, setInputKey] = useState(0)
  const [accounts, setAccounts] = useState<Blob | null>(null)

  const template = useMutation({
    mutationFn: async () => unwrap<Blob>((await client.GET(templatePath, { parseAs: 'blob' })) as never),
    onSuccess: (blob) => downloadBlob(blob, templateFilename),
    onError: (e) => toast.error(e.message),
  })

  const upload = useMutation({
    mutationFn: async (f: File) =>
      unwrap<unknown>(
        (await client.POST(importPath, {
          body: { file: f },
          bodySerializer: () => {
            const fd = new FormData()
            fd.append('file', f)
            return fd
          },
          ...(accountsFilename ? { parseAs: 'blob' } : {}),
        })) as never,
      ),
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
    // IMPORT_INVALID is shown in the table below instead.
    onError: (e) => {
      if (!importErrors(e)) toast.error(e.message)
      setFile(null)
      setInputKey((k) => k + 1)
    },
  })

  const rows = importErrors(upload.error)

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
    <Dialog open onOpenChange={(open) => !open && !upload.isPending && onClose()}>
      <DialogContent
        showCloseButton={!upload.isPending}
        onInteractOutside={(e) => upload.isPending && e.preventDefault()}
        onEscapeKeyDown={(e) => upload.isPending && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <Button variant="outline" className="self-start" disabled={template.isPending} onClick={() => template.mutate()}>
            Unduh Template
          </Button>
          <Input
            key={inputKey}
            type="file"
            accept=".xlsx,.csv"
            aria-label="File impor"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              upload.reset()
            }}
          />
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
          <Button variant="outline" disabled={upload.isPending} onClick={onClose}>
            Batal
          </Button>
          <Button disabled={!file || upload.isPending} onClick={() => file && upload.mutate(file)}>
            Impor
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
