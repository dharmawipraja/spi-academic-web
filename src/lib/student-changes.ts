import type { components } from './api/schema'
import { formatTanggal, formatTanggalWita } from './format'
import { nilaiText } from './magang'
import { ALUMNI_STATUS_LABELS, EXAM_LABELS, GENDER_LABELS, GRADER_ROLE_LABELS, INTAKE_WAVE_LABELS, LEVEL_LABELS, STUDENT_STATUS_LABELS } from './labels'
import { ASPECT_LABELS, COMPONENT_LABELS } from './nilai'

export type StudentChange = components['schemas']['StudentChange']
type Value = StudentChange['changes'][number]['from']

// The fields of a student's audit rows a reader knows; any other one (a count, an internal flag) is left out
const FIELD_LABELS: Record<string, string> = {
  name: 'Nama lengkap',
  nim: 'NIM',
  nik: 'NIK',
  birthPlace: 'Tempat lahir',
  birthDate: 'Tanggal lahir',
  gender: 'Gender',
  phone: 'No HP',
  email: 'Email',
  address: 'Alamat',
  emergencyName: 'Kontak darurat',
  emergencyRelation: 'Hubungan kontak darurat',
  emergencyPhone: 'No HP kontak darurat',
  jurusanId: 'Jurusan',
  level: 'Program',
  intakeYear: 'Tahun masuk',
  intakeWave: 'Gelombang masuk',
  angkatan: 'Angkatan',
  cohortId: 'Kelas',
  cameFromLevel: 'Asal',
  status: 'Status',
  statusSince: 'Sejak',
  statusReason: 'Alasan',
  reason: 'Alasan',
  startedOn: 'Mulai',
  endedOn: 'Selesai magang',
  ojtPartnerId: 'Tempat magang',
  partnerId: 'Tempat magang',
  supervisorId: 'Dosen pembimbing',
  laporanName: 'Laporan akhir',
  laporanReceivedOn: 'Laporan diterima',
  alumniStatus: 'Status alumni',
  lunasConfirmed: 'Lunas, dikonfirmasi keuangan',
  alumniSince: 'Alumni sejak',
  workplace: 'Tempat kerja',
  roundId: 'Gelombang wisuda',
  feePaidAt: 'Biaya wisuda',
  tidakIkutReason: 'Alasan tidak ikut',
  batalReason: 'Alasan batal',
}

const GRADE_FIELD_LABELS: Record<string, string> = { exam: 'Penilaian', role: 'Peran', dosenId: 'Dosen', ...COMPONENT_LABELS, ...ASPECT_LABELS }
// The parts of a grade, and a nilai sebelum sistem's score: numbers shown as a nilai
const NILAI_FIELDS = new Set([...Object.keys(COMPONENT_LABELS), ...Object.keys(ASPECT_LABELS), 'score'])

// A field some steps use in their own sense: a status fix's day is its Sejak, and only Koreksi kehadiran's outcome is the
// wisuda attendance (a laporan upload's is a different word)
const STEP_FIELD_LABELS: Record<string, Record<string, string>> = {
  'student.period_fixed': { startedOn: 'Sejak' },
  'graduation.attendance_fixed': { outcome: 'Kehadiran wisuda' },
  // D3's tugas akhir (SPI, 2026-12-01): its own document, penguji and nilai
  'tugas_akhir.uploaded': { name: 'Tugas akhir', receivedOn: 'Tugas akhir diterima' },
  'tugas_akhir.undone': { name: 'Tugas akhir', receivedOn: 'Tugas akhir diterima' },
  // One grader's save of the ujian laporan magang or tugas akhir (SPI, 2026-12-05): which exam and grader, the dosen picked
  // (the API gives the name) and the five parts. Rows from before then (the old single-penguji fields) show only the step.
  'magang.nilai_saved': GRADE_FIELD_LABELS,
  'tugas_akhir.nilai_saved': GRADE_FIELD_LABELS,
  // Template SPI (2026-12-06): the number a transkrip download gave, and the row of nilai sebelum sistem a Hapus removed
  'student.document_downloaded': { certificateNumber: 'No Sertifikat' },
  'student.prior_grade_deleted': { code: 'Kode mata kuliah', semester: 'Semester', sks: 'SKS', score: 'Nilai' },
  // Audit fixes (owner, 2026-12-08): one row per nilai sebelum sistem imported, and the No Sertifikat Admin Sistem took back
  'student.prior_grades_imported': { code: 'Kode mata kuliah', semester: 'Semester', sks: 'SKS', score: 'Nilai' },
  'student.certificate_taken_back': { certificateNumber: 'No Sertifikat', certificateLabel: 'Teks No Sertifikat', nextCertificateNumber: 'Nomor berikutnya' },
}

// Enum values by field, as the rest of the page words them
const VALUE_LABELS: Record<string, Record<string, string>> = {
  gender: GENDER_LABELS,
  level: LEVEL_LABELS,
  cameFromLevel: LEVEL_LABELS,
  intakeWave: INTAKE_WAVE_LABELS,
  status: STUDENT_STATUS_LABELS,
  alumniStatus: ALUMNI_STATUS_LABELS,
  outcome: { hadir: 'Hadir', tidak_hadir: 'Tidak hadir', tidak_ikut: 'Tidak ikut' },
  exam: EXAM_LABELS,
  role: GRADER_ROLE_LABELS,
}

function valueText(field: string, v: Value): string {
  if (v === null || v === '') return '(kosong)'
  if (typeof v === 'boolean') return v ? 'Ya' : 'Tidak'
  // A nilai as the rest of the page writes it ("40,5")
  if (typeof v === 'number') return NILAI_FIELDS.has(field) ? nilaiText(v) : String(v)
  if (field === 'feePaidAt') return `dibayar ${formatTanggalWita(v)}`
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return formatTanggal(v)
  return VALUE_LABELS[field]?.[v] ?? v
}

/** One line per change a reader knows: "Status: In house → Training"; a field filled from empty shows only its new value */
export function changeLines({ action, changes }: Pick<StudentChange, 'action' | 'changes'>): string[] {
  return changes.flatMap(({ field, from, to }) => {
    const label = STEP_FIELD_LABELS[action]?.[field] ?? FIELD_LABELS[field]
    if (!label) return []
    return [from === null ? `${label}: ${valueText(field, to)}` : `${label}: ${valueText(field, from)} → ${valueText(field, to)}`]
  })
}

// Only the step is shown for these: adding a student lists the whole record, and Lanjut program and its Urungkan put two
// different program entries side by side ("Status: Lulus → (kosong)"), which reads as a change that never happened
const STEP_ONLY = new Set(['student.created', 'student.imported', 'student.continued', 'student.continue_cancelled'])
export const stepOnly = (action: string) => STEP_ONLY.has(action)
