import { expect, test } from 'vitest'
import { AUDIT_ACTION_LABELS } from '@/features/audit/audit-labels'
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
  // Three dosen per exam (SPI, 2026-12-05): a save names its grader (role, from null), the dosen picked (by name) and the parts changed
  expect(changeLines({ action: 'magang.nilai_saved', changes: [{ field: 'role', from: null, to: 'penguji_1' }, { field: 'dosenId', from: null, to: 'Bu Sari' }, { field: 'kehadiran', from: null, to: 80 }, { field: 'ujian', from: 70, to: 40.5 }] }))
    .toEqual(['Peran: Penguji 1', 'Dosen: Bu Sari', 'Kehadiran: 80', 'Ujian: 70 → 40,5'])
  expect(changeLines({ action: 'tugas_akhir.nilai_saved', changes: [{ field: 'exam', from: null, to: 'tugas_akhir' }, { field: 'role', from: null, to: 'pembimbing' }, { field: 'tugas', from: 85.25, to: null }, { field: 'sikap', from: null, to: 0 }, { field: 'praktik', from: 60, to: 61 }] }))
    .toEqual(['Penilaian: Nilai tugas akhir', 'Peran: Pembimbing', 'Tugas: 85,25 → (kosong)', 'Sikap: 0', 'Praktik: 60 → 61'])
  // D3's tugas akhir document
  expect(changeLines({ action: 'tugas_akhir.uploaded', changes: [{ field: 'driveId', from: null, to: 'x' }, { field: 'name', from: null, to: 'TA.pdf' }, { field: 'receivedOn', from: null, to: '2027-06-01' }, { field: 'outcome', from: null, to: 'diterima' }] })).toEqual(['Tugas akhir: TA.pdf', 'Tugas akhir diterima: 1 Jun 2027'])
  expect(changeLines({ action: 'tugas_akhir.undone', changes: [{ field: 'name', from: 'TA.pdf', to: null }] })).toEqual(['Tugas akhir: TA.pdf → (kosong)'])
  expect(changeLines({ action: 'magang.laporan_uploaded', changes: [{ field: 'outcome', from: null, to: 'menunggu' }, { field: 'partnerId', from: 'Hotel A', to: 'Hotel B' }] })).toEqual(['Tempat magang: Hotel A → Hotel B'])
})

test('the template SPI actions have a Riwayat label and their fields read in Indonesian', () => {
  expect(AUDIT_ACTION_LABELS['student.prior_grades_imported']).toBe('Nilai sebelum sistem diimpor')
  expect(AUDIT_ACTION_LABELS['student.prior_grade_deleted']).toBe('Nilai sebelum sistem dihapus')
  expect(AUDIT_ACTION_LABELS['settings.updated']).toBe('Pengaturan dokumen diubah')
  expect(changeLines({ action: 'magang.nilai_saved', changes: [{ field: 'format', from: null, to: 35.5 }, { field: 'teori', from: 10, to: 12 }] }))
    .toEqual(['Kesesuaian format: 35,5', 'Konsep dan landasan teori: 10 → 12'])
  expect(changeLines({ action: 'student.document_downloaded', changes: [{ field: 'document', from: null, to: 'transkrip' }, { field: 'certificateNumber', from: null, to: 7 }] })).toEqual(['No Sertifikat: 7'])
  expect(changeLines({ action: 'student.prior_grade_deleted', changes: [{ field: 'code', from: 'MK101', to: null }, { field: 'score', from: 84.5, to: null }] }))
    .toEqual(['Kode mata kuliah: MK101 → (kosong)', 'Nilai: 84,5 → (kosong)'])
  expect(changeLines({ action: 'student.updated', changes: [{ field: 'birthPlace', from: null, to: 'Denpasar' }, { field: 'birthDate', from: '2004-03-09', to: '2004-03-10' }] }))
    .toEqual(['Tempat lahir: Denpasar', 'Tanggal lahir: 9 Mar 2004 → 10 Mar 2004'])
  expect(changeLines({ action: 'student.updated', changes: [{ field: 'address', from: 'Jl. Kenanga 3', to: null }] })).toEqual(['Alamat: Jl. Kenanga 3 → (kosong)'])
})

test('the audit-fix actions of 2026-12-08 read in Indonesian', () => {
  expect(AUDIT_ACTION_LABELS['student.certificate_taken_back']).toBe('Nomor sertifikat ditarik kembali')
  expect(changeLines({ action: 'student.certificate_taken_back', changes: [{ field: 'certificateNumber', from: 7, to: null }, { field: 'nextCertificateNumber', from: 8, to: 7 }] }))
    .toEqual(['No Sertifikat: 7 → (kosong)', 'Nomor berikutnya: 8 → 7'])
  expect(changeLines({ action: 'student.prior_grades_imported', changes: [{ field: 'code', from: null, to: 'MK101' }, { field: 'score', from: null, to: 80 }] }))
    .toEqual(['Kode mata kuliah: MK101', 'Nilai: 80'])
})

test('the tick Lunas, dikonfirmasi keuangan reads in Indonesian (SAK-111)', () => {
  expect(AUDIT_ACTION_LABELS['student.lunas_confirmed']).toBe('Lunas, dikonfirmasi keuangan diubah')
  expect(changeLines({ action: 'student.lunas_confirmed', changes: [{ field: 'lunasConfirmed', from: false, to: true }] })).toEqual(['Lunas, dikonfirmasi keuangan: Tidak → Ya'])
})
