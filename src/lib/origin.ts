import type { components } from '@/lib/api/schema'
import { LEVEL_LABELS } from '@/lib/labels'

type Origin = components['schemas']['StudentSummary']['origin']

// Where a program entry came from: a new student, or one continued from a lower program
export function originLabel(o: Origin): string {
  if (o.kind === 'baru' || !o.fromLevel) return 'Baru'
  const from = LEVEL_LABELS[o.fromLevel]
  return `Lanjut dari ${from} (${o.kind === 'sebelum_sistem' ? 'sebelum sistem' : o.fromStatus === 'naik_program' ? 'Naik program' : 'Lulus'})`
}
