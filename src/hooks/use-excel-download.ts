import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { unwrap } from '@/lib/api/client'
import { downloadBlob, fileNameOf } from '@/lib/download'

type BlobResult = { data?: Blob; error?: unknown; response: Response }

/** An "Unduh Excel" button's download: saves the file under the name the API gave it (`fallback` if none), toasts a failure */
export function useExcelDownload(fallback: string, get: () => Promise<BlobResult>, onDone?: () => void) {
  return useMutation({
    mutationFn: async () => {
      const { data, error, response } = await get()
      // The exports document no error body type, so the error is narrowed to the standard shape unwrap reads
      const blob = unwrap<Blob>({ data, error: error as Parameters<typeof unwrap>[0]['error'], response })
      return { blob, name: fileNameOf(response, fallback) }
    },
    onSuccess: ({ blob, name }) => {
      downloadBlob(blob, name)
      onDone?.()
    },
    onError: (e) => toast.error(e.message),
  })
}
