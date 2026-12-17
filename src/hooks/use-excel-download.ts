import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { unwrap } from '@/lib/api/client'
import { downloadBlob, fileNameOf } from '@/lib/download'

type BlobResult = { data?: Blob; error?: Parameters<typeof unwrap>[0]['error']; response: Response }

/** An "Unduh Excel" button's download: saves the file under the name the API gave it (`fallback` if none), toasts a failure */
export function useExcelDownload(fallback: string, get: () => Promise<BlobResult>, onDone?: () => void) {
  return useMutation({
    mutationFn: async () => {
      const r = await get()
      return { blob: unwrap<Blob>(r), name: fileNameOf(r.response, fallback) }
    },
    onSuccess: ({ blob, name }) => {
      downloadBlob(blob, name)
      onDone?.()
    },
    onError: (e) => toast.error(e.message),
  })
}
