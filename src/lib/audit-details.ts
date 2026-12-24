import { ATTENDANCE_LABELS } from './attendance'
import { COMPONENT_LABELS, scoreText, visibleComponents, type Component } from './nilai'

/** One mahasiswa inside a nilai or absensi save, and what changed for them ("UAS: 70 → 85") */
export type PersonChange = { id: string; who: string; lines: string[] }

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const objects = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : [])
// Every component, in the order staff enter nilai in
const COMPONENTS = visibleComponents({ kehadiran: 1, tugas: 1, sikap: 1, ujian: 1, praktik: 1 })

const score = (v: unknown) => (typeof v === 'number' ? scoreText(v) : '(kosong)')
const status = (v: unknown) => (typeof v === 'string' ? (ATTENDANCE_LABELS as Record<string, string>)[v] ?? v : '(belum diisi)')
const nilaiLines = (before: unknown, after: unknown): string[] => {
  const [b, a] = [isObj(before) ? before : {}, isObj(after) ? after : {}]
  return COMPONENTS.filter((c: Component) => c in a && (a[c] ?? null) !== (b[c] ?? null)).map((c) => `${COMPONENT_LABELS[c]}: ${score(b[c])} → ${score(a[c])}`)
}

/**
 * An audit row's `after`, split for reading: the mahasiswa whose nilai (Simpan nilai, or scores that followed a kelas move)
 * or absensi changed, and whatever else it holds. `names` gives the mahasiswa behind an id; one with no name shows its id.
 */
export function auditPeople(after: unknown, names: Record<string, string>): { people: PersonChange[]; rest: unknown } {
  if (!isObj(after)) return { people: [], rest: after }
  const { rows, scoresMoved, students, ...rest } = after
  const person = (id: unknown, lines: string[]): PersonChange => ({ id: String(id), who: names[String(id)] ?? String(id), lines })
  const people = [
    ...objects(rows).map((r) => person(r.enrollmentId, nilaiLines(r.before, r.after))),
    ...objects(scoresMoved).map((r) => person(r.toEnrollmentId, nilaiLines(r.before, r.after))),
    ...objects(students).map((r) => person(r.studentProfileId, [`${status(r.before)} → ${status(r.after)}`])),
  ].filter((p) => p.lines.length)
  // Not one of these shapes (a count under the same name): leave the row as it is
  return people.length ? { people: people.sort((x, y) => x.who.localeCompare(y.who, 'id')), rest } : { people: [], rest: after }
}

/** Nothing to show: no value, or an object with no fields */
export const isBlank = (v: unknown): boolean => v === null || v === undefined || (isObj(v) && Object.keys(v).length === 0)
