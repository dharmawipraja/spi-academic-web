import { useMutation } from '@tanstack/react-query'
import { DownloadIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { unwrap } from '@/lib/api/client'
import { downloadBlob, fileNameOf } from '@/lib/download'

type Answer = { data?: unknown; error?: unknown; response: Response }

/**
 * A laporan, tugas akhir or MoU PDF, fetched through the API and saved as a download. No page links to Google Drive
 * (owner, 2026-12-04), so nobody needs the Drive folder shared. `load` is the typed `api.GET(..., { parseAs: 'blob' })`.
 */
export function FileDownload({ load, label, fallbackName }: { load: () => Promise<Answer>; label: string; fallbackName: string }) {
  const get = useMutation({
    mutationFn: async () => {
      const r = await load()
      return { blob: unwrap<Blob>(r as Parameters<typeof unwrap<Blob>>[0]), name: fileNameOf(r.response, fallbackName) }
    },
    onSuccess: ({ blob, name }) => downloadBlob(blob, name),
    onError: (e) => toast.error(e.message),
  })
  return (
    <Button variant="link" size="sm" className="h-auto min-h-11 justify-start self-start px-0 text-left whitespace-normal md:min-h-0" disabled={get.isPending} onClick={() => get.mutate()}>
      <DownloadIcon aria-hidden className="size-3.5 shrink-0" />
      <span className="break-all">{get.isPending ? 'Mengunduh…' : label}</span>
    </Button>
  )
}
