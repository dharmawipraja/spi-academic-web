import type { components } from '@/lib/api/schema'
import { type MANUAL_STATUSES, isAway } from '@/lib/labels'

type Body = components['schemas']['BulkStatusBody']
export type PickedStatus = (typeof MANUAL_STATUSES)[number] | ''

/**
 * Bulk Ubah status: what the preview asks and what Simpan sends (null until a status is picked).
 * The preview leaves out the Alasan, which decides no skip, so typing it asks for no new preview. With nothing picked it
 * still runs, on any status, for who is selected (total, byStatus): what it says of that status (changing, skipped) is not
 * to be shown then.
 */
export function bulkStatusBodies(i: { target: Body['target']; picked: PickedStatus; reason: string; since: string }): { preview: Body; apply: Body | null; missingReason: boolean } {
  const { target, picked, since } = i
  const reason = i.reason.trim()
  const preview: Body = { target, status: picked || 'in_house', ...(since && { since }) }
  const away = !!picked && isAway(picked)
  return {
    preview,
    apply: picked ? { ...preview, ...(away && reason && { reason }) } : null,
    // Cuti and Keluar are saved with their reason
    missingReason: away && !reason,
  }
}
