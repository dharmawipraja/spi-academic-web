import { expect, test } from 'vitest'
import { changeLines, stepOnly } from './student-changes'

test('changeLines words each known field as the page does, and leaves out the rest', () => {
  expect(changeLines({ action: 'student.updated', changes: [
    { field: 'status', from: 'in_house', to: 'training' },
    { field: 'phone', from: '081', to: '082' },
    { field: 'cohortId', from: null, to: 'FBS1-26A' },
    { field: 'statusReason', from: 'Sakit', to: null },
    { field: 'statusSince', from: '2026-11-03', to: '2026-11-04' },
    { field: 'classesJoined', from: null, to: 3 },
    { field: 'magang', from: null, to: 'berhenti' },
  ] })).toEqual([
    'Status: In house → Magang',
    'No HP: 081 → 082',
    'Kelas: FBS1-26A',
    'Alasan: Sakit → (kosong)',
    'Sejak: 3 Nov 2026 → 4 Nov 2026',
  ])
})

test('the wisuda fee tick reads as the day it was paid', () => {
  expect(changeLines({ action: 'graduation.tandai_bayar', changes: [{ field: 'feePaidAt', from: null, to: '2026-11-03T16:30:00Z' }] })).toEqual(['Biaya wisuda: dibayar 4 Nov 2026'])
  expect(changeLines({ action: 'graduation.hapus_tanda_bayar', changes: [{ field: 'feePaidAt', from: '2026-11-03T16:30:00Z', to: null }] })).toEqual(['Biaya wisuda: dibayar 4 Nov 2026 → (kosong)'])
})

test('adding a student and Lanjut program show only the step; an edit shows its fields', () => {
  expect(['student.created', 'student.imported', 'student.continued', 'student.continue_cancelled', 'student.updated'].map(stepOnly)).toEqual([true, true, true, true, false])
})

test('a field some steps use in their own sense is worded for that step', () => {
  expect(changeLines({ action: 'student.period_fixed', changes: [{ field: 'startedOn', from: '2026-11-03', to: '2026-11-04' }, { field: 'reason', from: 'Sakit', to: 'Sakit keras' }] }))
    .toEqual(['Sejak: 3 Nov 2026 → 4 Nov 2026', 'Alasan: Sakit → Sakit keras'])
  expect(changeLines({ action: 'graduation.attendance_fixed', changes: [{ field: 'outcome', from: 'tidak_ikut', to: 'hadir' }] })).toEqual(['Kehadiran wisuda: Tidak ikut → Hadir'])
  // A laporan upload's outcome is another word, so it isn't shown as the wisuda attendance
  expect(changeLines({ action: 'magang.nilai_saved', changes: [{ field: 'tugasAkhirScore', from: 78, to: 40.5 }, { field: 'examinerId', from: null, to: 'Bu Sari' }] })).toEqual(['Nilai tugas akhir: 78 → 40,5', 'Dosen penguji: Bu Sari'])
  expect(changeLines({ action: 'magang.laporan_uploaded', changes: [{ field: 'outcome', from: null, to: 'menunggu' }, { field: 'partnerId', from: 'Hotel A', to: 'Hotel B' }] })).toEqual(['Tempat magang: Hotel A → Hotel B'])
})
