import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FileInput } from '@/components/file-input'
import { api, unwrap } from '@/lib/api/client'
import { importErrors, type ImportRowError } from '@/lib/import-errors'

// 17 rows with the same mistake read as one line: "baris 3, 4, 5 ..." per column and message
function grouped(errors: ImportRowError[]) {
  const map = new Map<string, { column?: string; message: string; rows: number[] }>()
  for (const e of errors) {
    const key = `${e.column ?? ''}\u0000${e.message}`
    const g = map.get(key) ?? { column: e.column, message: e.message, rows: [] }
    if (e.row !== 0) g.rows.push(e.row)
    map.set(key, g)
  }
  return [...map.values()]
}

// Check first, save second: the dry run sends nothing to the database, and the confirm sends the same bytes
export function NilaiImportDialog({ offeringId, onImported, onClose }: { offeringId: string; onImported: () => void; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [checked, setChecked] = useState<{ file: File; count: number } | null>(null)
  const [inputKey, setInputKey] = useState(0)

  const send = (f: File, dryRun: boolean) =>
    api.POST('/api/class-offerings/{id}/nilai/import', {
      params: { path: { id: offeringId }, query: dryRun ? { dryRun: '1' } : {} },
      body: { file: f as unknown as string },
      bodySerializer: () => {
        const fd = new FormData()
        fd.append('file', f)
        return fd
      },
    })
  // A failure throws the picked file away: Chrome refuses to resend a file edited on disk
  const failed = (e: Error) => {
    if (!importErrors(e)) toast.error(e.message)
    setFile(null)
    setChecked(null)
    setInputKey((k) => k + 1)
  }

  const check = useMutation({
    mutationFn: async (f: File) => {
      const copy = new File([await f.arrayBuffer()], f.name, { type: f.type })
      return { file: copy, count: unwrap(await send(copy, true)).imported }
    },
    onSuccess: setChecked,
    onError: failed,
  })
  const save = useMutation({
    mutationFn: async (f: File) => unwrap(await send(f, false)),
    onSuccess: (data) => {
      toast.success(`${data.imported} baris nilai disimpan`)
      onImported()
      onClose()
    },
    onError: failed,
  })

  const busy = check.isPending || save.isPending
  const errors = importErrors(check.error ?? save.error)
  const groups = errors ? grouped(errors) : []

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent showCloseButton={!busy} onInteractOutside={(e) => busy && e.preventDefault()} onEscapeKeyDown={(e) => busy && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Unggah nilai</DialogTitle>
          <DialogDescription>Pilih template yang sudah diisi. Diperiksa dulu, belum ada yang disimpan sampai Anda memastikan.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <FileInput
            key={inputKey}
            id="nilai-file"
            label="File nilai"
            accept=".xlsx"
            file={file}
            disabled={busy}
            onChange={(f) => {
              setFile(f)
              setChecked(null)
              check.reset()
              save.reset()
            }}
          />
          {checked && (
            <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
              {checked.count === 0 ? (
                <>Tidak ada nilai yang berubah di {checked.file.name}.</>
              ) : (
                <>
                  File sudah diperiksa dan tidak ada yang salah: <span className="font-medium">{checked.count} baris</span> nilai berubah. Belum ada yang disimpan.
                </>
              )}
            </p>
          )}
          {errors && (
            <div className="flex flex-col gap-2">
              <p role="alert" className="text-sm text-destructive">
                {errors.length} masalah ditemukan. Tidak ada nilai yang disimpan. Perbaiki lalu unggah ulang.
              </p>
              <ul className="max-h-64 space-y-2 overflow-auto rounded-md border p-3 text-sm">
                {groups.map((g, i) => (
                  <li key={i} className="wrap-break-word">
                    <span className="font-medium">{g.column ?? 'Umum'}</span>: {g.message}
                    {g.rows.length > 0 && <span className="text-muted-foreground"> (baris {g.rows.join(', ')})</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Batal
          </Button>
          {checked && checked.count > 0 ? (
            <Button disabled={busy} onClick={() => save.mutate(checked.file)}>
              {save.isPending ? 'Menyimpan…' : `Simpan ${checked.count} baris`}
            </Button>
          ) : (
            <Button disabled={!file || busy || !!checked} onClick={() => file && check.mutate(file)}>
              {check.isPending ? 'Memeriksa…' : 'Periksa file'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
