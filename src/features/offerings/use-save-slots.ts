import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import type { SlotRow } from '@/lib/schedule'

type Slots = components['schemas']['ClassOffering']['slots']

/** Someone else saved this class's jadwal since the screen opened, so nothing was saved */
export const isStaleClass = (e: unknown) => e instanceof ApiError && e.code === 'STALE_CLASS'

/**
 * The one save of a class's jadwal, for the class page and Atur jadwal's panel. `before` is the jadwal the screen opened
 * with, so a change someone saved since is refused (isStaleClass) instead of overwritten. After a save or that refusal it
 * stays pending until the class is read again, so the next change never builds on the old jadwal (a PUT replaces it
 * all); mutate's own onSuccess and onError run only then. `onSaved` runs at once, with what was sent.
 */
export function useSaveSlots(onSaved?: (sent: SlotRow[]) => void) {
  const qc = useQueryClient()
  const reload = () => qc.invalidateQueries({ queryKey: ['class-offerings'] })
  return useMutation({
    mutationFn: async (v: { id: string; slots: SlotRow[]; before: Slots; done?: string }) =>
      unwrap(await api.PUT('/api/class-offerings/{id}/slots', { params: { path: { id: v.id } }, body: { slots: v.slots, before: v.before } })),
    onSuccess: (_, v) => {
      onSaved?.(v.slots)
      toast.success(v.done ?? 'Jadwal disimpan')
      return reload()
    },
    onError: (e) => {
      toast.error(e.message)
      // A room switched off meanwhile (ROOM_INACTIVE) drops out of the picker
      void qc.invalidateQueries({ queryKey: ['rooms'] })
      const reloaded = reload()
      return isStaleClass(e) ? reloaded : undefined
    },
  })
}
