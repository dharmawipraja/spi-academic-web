import { expect, test } from 'vitest'
import { auditPeople, isBlank } from './audit-details'

const names = { e1: 'Budi (26FBS1002)', e2: 'Ayu (26FBS1001)', p1: 'Ayu (26FBS1001)' }

test('a nilai save reads as one line per component, by mahasiswa, in the sheet\'s order', () => {
  expect(auditPeople({ rows: [
    { enrollmentId: 'e1', before: { praktik: 60, ujian: 70 }, after: { praktik: 61.5, ujian: null } },
    { enrollmentId: 'e2', before: { tugas: null }, after: { tugas: 0 } },
    { enrollmentId: 'gone', before: { sikap: 1 }, after: { sikap: 2 } },
  ] }, names)).toEqual({ rest: {}, people: [
    { id: 'e2', who: 'Ayu (26FBS1001)', lines: ['Tugas: (kosong) → 0'] },
    { id: 'e1', who: 'Budi (26FBS1002)', lines: ['UAS: 70 → (kosong)', 'Praktik: 60 → 61,5'] },
    { id: 'gone', who: 'gone', lines: ['Sikap: 1 → 2'] },
  ] })
})

test('scores that moved show only what differs, beside the rest of the row; absensi reads as its statuses', () => {
  expect(auditPeople({ studentsBack: 1, scoresMoved: [{ fromEnrollmentId: 'x', toEnrollmentId: 'e2', before: { tugas: 5, ujian: null }, after: { tugas: 5, ujian: 70 } }] }, names))
    .toEqual({ rest: { studentsBack: 1 }, people: [{ id: 'e2', who: 'Ayu (26FBS1001)', lines: ['UAS: (kosong) → 70'] }] })
  expect(auditPeople({ students: [{ studentProfileId: 'p1', before: null, after: 'hadir' }] }, names).people)
    .toEqual([{ id: 'p1', who: 'Ayu (26FBS1001)', lines: ['(belum diisi) → Hadir'] }])
})

test('any other row is left as it is', () => {
  for (const after of [null, 'x', { students: 12 }, { rows: [], name: 'R1' }]) expect(auditPeople(after, names)).toEqual({ people: [], rest: after })
  expect([null, undefined, {}, { a: null }, 0, []].map(isBlank)).toEqual([true, true, true, false, false, false])
})
