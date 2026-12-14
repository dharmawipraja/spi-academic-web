import { useBlocker } from '@tanstack/react-router'
import { ConfirmDialog } from '@/components/confirm-dialog'

// The one question asked before typed changes are thrown away, by Batal or by leaving the page; `what` names them
export function DiscardDialog({ what = 'perubahan', onConfirm, onClose }: { what?: string; onConfirm: () => void; onClose: () => void }) {
  return <ConfirmDialog title={`Buang ${what} yang belum disimpan?`} description="Isian yang sudah diubah akan hilang." confirmLabel={`Buang ${what}`} onConfirm={onConfirm} onClose={onClose} />
}

// While `when`, leaving by a link, Back or the menu asks first; closing or reloading the tab gets the browser's own prompt.
// Not while `saving`: the changes are on their way, so nothing would be thrown away, and a page that starts its form afresh
// when the save lands would drop the question and the tap with it (the absensi page did)
export function UnsavedChangesGuard({ when, saving = false }: { when: boolean; saving?: boolean }) {
  const { status, proceed, reset } = useBlocker({ shouldBlockFn: () => when && !saving, enableBeforeUnload: () => when && !saving, withResolver: true })
  return status === 'blocked' ? <DiscardDialog onConfirm={proceed} onClose={reset} /> : null
}
