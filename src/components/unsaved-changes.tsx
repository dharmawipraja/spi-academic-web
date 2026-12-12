import { useBlocker } from '@tanstack/react-router'
import { ConfirmDialog } from '@/components/confirm-dialog'

// The one question asked before typed changes are thrown away, by Batal or by leaving the page; `what` names them
export function DiscardDialog({ what = 'perubahan', onConfirm, onClose }: { what?: string; onConfirm: () => void; onClose: () => void }) {
  return <ConfirmDialog title={`Buang ${what} yang belum disimpan?`} description="Isian yang sudah diubah akan hilang." confirmLabel={`Buang ${what}`} onConfirm={onConfirm} onClose={onClose} />
}

// While `when`, leaving by a link, Back or the menu asks first; closing or reloading the tab gets the browser's own prompt
export function UnsavedChangesGuard({ when }: { when: boolean }) {
  const { status, proceed, reset } = useBlocker({ shouldBlockFn: () => when, enableBeforeUnload: () => when, withResolver: true })
  return status === 'blocked' ? <DiscardDialog onConfirm={proceed} onClose={reset} /> : null
}
