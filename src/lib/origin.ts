import type { components } from '@/lib/api/schema'
import { LEVEL_LABELS } from '@/lib/labels'

// Where a program entry came from: a new student, or one continued from a lower program
export function originLabel(o: components['schemas']['StudentSummary']['origin']): string {
  if (o.kind === 'baru' || !o.fromLevel) return 'Baru'
  const from = LEVEL_LABELS[o.fromLevel]
  return `Lanjut dari ${from} (${o.kind === 'sebelum_sistem' ? 'sebelum sistem' : o.fromStatus === 'naik_program' ? 'Naik program' : 'Lulus'})`
}
