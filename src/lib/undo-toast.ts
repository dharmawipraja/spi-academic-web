import { toast } from 'sonner'

/** A success toast with "Urungkan", open for 10 s. `onUndo` does the undo; a refusal shows as an error toast. */
export function undoToast(text: string, onUndo: () => Promise<void>) {
  toast.success(text, {
    duration: 10_000,
    action: { label: 'Urungkan', onClick: () => void onUndo().catch((e: Error) => toast.error(e.message)) },
  })
}
