import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { useActionOutcome } from '@/hooks/use-action-outcome'
import { api, unwrap } from '@/lib/api/client'
import type { WisudaAction } from '@/lib/entry-actions'
import { wisudaAsk, wisudaBody, wisudaWords } from '@/lib/graduation'
import { refreshStudentViews } from '@/lib/student-views'
import { ReasonDialog } from './reason-dialog'

// A wisuda record (its id) and the student's name
type Row = { id: string; name: string }
type Asking = { action: WisudaAction; rows: Row[]; dropped: number; fromTicks: boolean }

/**
 * The wisuda actions, the same from the Wisuda page and the student page: `ask` asks what the action needs first
 * (`wisudaAsk`), sends it, and shows what it did with Urungkan (`useActionOutcome`). `dropped`: ticked students it did not
 * fit, named in the confirm; `fromTicks`: run from the page's ticks, which `pick` sets. The caller renders `dialogs`.
 */
export function useWisudaActions(pick?: (ids: string[]) => void) {
  const qc = useQueryClient()
  const outcome = useActionOutcome(pick)
  const [asking, setAsking] = useState<Asking | null>(null)
  const act = useMutation({
    mutationFn: async ({ action, rows, reason }: Asking & { reason?: string }) =>
      unwrap(await api.POST('/api/graduation-candidates/actions', { body: wisudaBody(action, rows.map((r) => r.id), reason) })),
    onSuccess: (r, { action, rows, fromTicks }) => {
      setAsking(null)
      // Returned, so the action stays pending until the views have refetched: Tandai bayar turns into Hapus tanda bayar in
      // the same spot, and a late second click of a double click must not land on it
      const refreshed = refreshStudentViews(qc)
      outcome.report(r, wisudaWords(action), {
        name: rows.length === 1 ? rows[0]?.name : undefined,
        fromTicks,
        undo: async () => {
          const undone = unwrap(await api.POST('/api/graduation-candidates/undo', { body: { auditIds: r.undo } }))
          void refreshStudentViews(qc)
          // The API's words as they are: a skip may carry no NIM or name when the record is gone
          if (undone.skipped.length) throw new Error(undone.skipped.map((s) => s.message).join(' '))
        },
      })
      return refreshed
    },
    // The dialog stays open, so a typed reason isn't lost: Batal closes it
    onError: (e) => toast.error(e.message),
  })
  const ask = (action: WisudaAction, rows: Row[], o: { dropped?: number; fromTicks?: boolean } = {}) => {
    // Nobody it fits, or a second click while the first is on its way (a row button or the panel has no disabled state)
    if (rows.length === 0 || act.isPending) return
    const next = { action, rows, dropped: o.dropped ?? 0, fromTicks: !!o.fromTicks }
    if (wisudaAsk(action, rows.map((r) => r.name), next.dropped).step === 'run') act.mutate(next)
    else setAsking(next)
  }
  const words = asking && wisudaAsk(asking.action, asking.rows.map((r) => r.name), asking.dropped)
  return {
    ask,
    pending: act.isPending,
    dialogs: (
      <>
        {asking && words?.step === 'reason' && (
          <ReasonDialog title={words.title} description={words.description} confirmLabel={words.confirmLabel} pending={act.isPending} onSubmit={(reason) => act.mutate({ ...asking, reason })} onClose={() => setAsking(null)} />
        )}
        {asking && words?.step === 'confirm' && (
          <ConfirmDialog title={words.title} description={words.description} confirmLabel={words.confirmLabel} pending={act.isPending} onConfirm={() => act.mutate(asking)} onClose={() => setAsking(null)} />
        )}
        {outcome.dialog}
      </>
    ),
  }
}
