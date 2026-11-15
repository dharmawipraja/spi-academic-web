import type { components } from '@/lib/api/schema'
import { LEVEL_LABELS } from '@/lib/labels'

type Origin = components['schemas']['StudentSummary']['origin']
type HistoryProgram = Pick<components['schemas']['StudentHistory']['programs'][number], 'id' | 'level' | 'status' | 'cameFromLevel'>

// Where a program entry came from: a new student, or one continued from a lower program
export function originLabel(o: Origin): string {
  if (o.kind === 'baru' || !o.fromLevel) return 'Baru'
  const from = LEVEL_LABELS[o.fromLevel]
  return `Lanjut dari ${from} (${o.kind === 'sebelum_sistem' ? 'sebelum sistem' : o.fromStatus === 'naik_program' ? 'Naik program' : 'Lulus'})`
}

// The asal of entry `i` in Riwayat program, whose list is the chain oldest first: a later entry came from the one before
// it (Lulus or Naik program), the first one from a program before the system or from nothing
export function programOriginLabel(programs: HistoryProgram[], i: number): string {
  const p = programs[i]
  const before = programs[i - 1]
  return originLabel(before
    ? { kind: 'lanjut', fromLevel: before.level, fromStatus: before.status === 'naik_program' ? 'naik_program' : 'lulus', fromProfileId: before.id }
    : { kind: p.cameFromLevel ? 'sebelum_sistem' : 'baru', fromLevel: p.cameFromLevel, fromStatus: null, fromProfileId: null })
}
