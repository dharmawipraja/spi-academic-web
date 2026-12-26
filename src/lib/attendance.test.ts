import { expect, test } from 'vitest'
import { absensiLines, attendanceBody, changedStatuses, countStatuses, fillAllHadir, missingNotes, myMeetingState } from './attendance'

const students = [{ studentProfileId: 'a', status: 'hadir' as const }, { studentProfileId: 'b', status: null }, { studentProfileId: 'c', status: 'sakit' as const }]

test('countStatuses counts each status and the empty ones', () => {
  expect(countStatuses([{ status: 'hadir' }, { status: null }, { status: 'sakit' }, { status: 'hadir' }])).toEqual({ hadir: 2, izin: 0, sakit: 1, alpa: 0, empty: 1 })
})

test('fillAllHadir fills only the empty ones', () => {
  expect(fillAllHadir({ a: 'hadir', b: null, c: 'sakit' }, students)).toEqual({ a: 'hadir', b: 'hadir', c: 'sakit' })
})

test('changedStatuses lists only what differs from the saved list, null for one emptied', () => {
  const saved = { a: 'hadir', b: null, c: 'sakit' } as const
  expect(changedStatuses(saved, { a: 'hadir', b: 'izin', c: null })).toEqual([{ studentProfileId: 'b', status: 'izin' }, { studentProfileId: 'c', status: null }])
  expect(changedStatuses(saved, { ...saved })).toEqual([])
})

// Materi Pokok and Metode Pembelajaran are required, Catatan is optional (owner, 2026-12-26), as the API refuses (MATERI_METODE_REQUIRED)
const blank = { materi: '', metode: '', catatan: '' }
test('a filled meeting misses whichever of Materi Pokok and Metode Pembelajaran is blank, spaces counting as blank, never Catatan', () => {
  const draft = { a: 'hadir', b: null } as const
  expect(missingNotes(blank, draft)).toEqual(['materi', 'metode'])
  expect(missingNotes({ ...blank, materi: ' \n', metode: 'Ceramah' }, draft)).toEqual(['materi'])
  expect(missingNotes({ ...blank, materi: 'Mise en place', metode: ' ' }, draft)).toEqual(['metode'])
  expect(missingNotes({ ...blank, materi: 'Mise en place', metode: 'Ceramah' }, draft)).toEqual([])
})

test('one note without any status is half a record, Catatan too; an emptied meeting misses nothing, so it can be saved empty', () => {
  expect(missingNotes({ ...blank, materi: 'Mise en place' }, { a: null })).toEqual(['metode'])
  expect(missingNotes({ ...blank, metode: 'Ceramah' }, {})).toEqual(['materi'])
  expect(missingNotes({ ...blank, catatan: 'Proyektor rusak' }, { a: null })).toEqual(['materi', 'metode'])
  expect(missingNotes({ ...blank, metode: ' ' }, { a: null, b: null })).toEqual([])
})

test('Simpan sends the statuses and notes changed here, trimmed, and nothing when nothing changed', () => {
  const saved = { materi: 'Mise en place', metode: null, catatan: null, draft: { a: 'hadir', b: null } } as const
  // Materi untouched, so it isn't sent: someone else may have just rewritten it
  expect(attendanceBody(saved, { ...blank, materi: 'Mise en place ', metode: ' Ceramah ', draft: { a: 'hadir', b: 'izin' } })).toEqual({ metode: 'Ceramah', statuses: [{ studentProfileId: 'b', status: 'izin' }] })
  expect(attendanceBody(saved, { ...blank, materi: 'Mise en place', catatan: ' Proyektor rusak', draft: { a: 'hadir', b: null } })).toEqual({ catatan: 'Proyektor rusak', statuses: [] })
  expect(attendanceBody(saved, { ...blank, materi: ' ', draft: { a: null, b: null } })).toEqual({ materi: null, statuses: [{ studentProfileId: 'a', status: null }] })
  expect(attendanceBody(saved, { ...blank, materi: 'Mise en place', draft: { a: 'hadir', b: null } })).toBeNull()
})

test('a student\'s own meeting reads as its status, belum diisi when the dosen has not filled it, and dibatalkan when cancelled (SAK-7)', () => {
  expect(myMeetingState({ status: 'alpa', cancelled: false })).toEqual({ label: 'Alpa', tone: 'normal' })
  expect(myMeetingState({ status: null, cancelled: false })).toEqual({ label: 'Belum diisi', tone: 'pending' })
  expect(myMeetingState({ status: null, cancelled: true })).toEqual({ label: 'Dibatalkan', tone: 'muted' })
})

test('a mata kuliah\'s absensi line counts the meetings held and those still blank (SAK-7)', () => {
  expect(absensiLines({ hadir: 10, izin: 1, sakit: 0, alpa: 1, empty: 1 })).toEqual(['Hadir 10 · Izin 1 · Sakit 0 · Alpa 1', '13 pertemuan · 1 belum diisi'])
  expect(absensiLines({ hadir: 2, izin: 0, sakit: 0, alpa: 0, empty: 0 })).toEqual(['Hadir 2 · Izin 0 · Sakit 0 · Alpa 0', '2 pertemuan'])
  expect(absensiLines({ hadir: 0, izin: 0, sakit: 0, alpa: 0, empty: 0 })).toEqual(['Hadir 0 · Izin 0 · Sakit 0 · Alpa 0', 'Belum ada pertemuan'])
})
