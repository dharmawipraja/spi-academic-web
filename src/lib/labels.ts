import type { components } from '@/lib/api/schema'

export const LEVELS = ['d1', 'd2', 'd3'] as const
export type Level = (typeof LEVELS)[number]
export const LEVEL_LABELS: Record<Level, string> = { d1: 'D1', d2: 'D2', d3: 'D3' }
// mirrors academic-api src/types.ts; the API enforces it
// Gelombang masuk: Reguler starts in Ganjil, Non-reguler in Genap; both share the year's Angkatan
export const INTAKE_WAVES = ['reguler', 'non_reguler'] as const
export type IntakeWave = (typeof INTAKE_WAVES)[number]
export const INTAKE_WAVE_LABELS: Record<IntakeWave, string> = { reguler: 'Reguler', non_reguler: 'Non-reguler' }
export const LEVEL_SEMESTERS: Record<Level, number> = { d1: 2, d2: 4, d3: 6 }
// The most jadwal rows a kelas kuliah has in a week: the API refuses more (ClassWeek in its offerings service)
export const MAX_SLOTS = 14
// No kuliah in a magang or tugas akhir semester, so its kurikulum stays empty (SPI, 2026-12-01; the API's SEMESTER_KINDS)
type SemesterKind = 'kuliah' | 'magang' | 'tugas_akhir'
export const SEMESTER_KINDS: Record<Level, readonly SemesterKind[]> = {
  d1: ['kuliah', 'magang'],
  d2: ['kuliah', 'kuliah', 'magang', 'magang'],
  d3: ['kuliah', 'kuliah', 'magang', 'magang', 'kuliah', 'tugas_akhir'],
}
export const SEMESTER_KIND_LABELS: Record<SemesterKind, string> = { kuliah: 'kuliah', magang: 'magang', tugas_akhir: 'tugas akhir' }
// What a kurikulum column says in place of its mata kuliah; null for a kuliah semester
export const semesterNote = (level: Level, semester: number) => {
  const kind = SEMESTER_KINDS[level][semester - 1]
  return kind && kind !== 'kuliah' ? `Semester ${SEMESTER_KIND_LABELS[kind]}, tanpa mata kuliah` : null
}
// The other kuliah semesters a mata kuliah can move to on the kurikulum board; none for D1, so no empty submenu (SAK-100)
export const moveTargets = (level: Level, from: number): number[] =>
  SEMESTER_KINDS[level].flatMap((kind, i) => (kind === 'kuliah' && i + 1 !== from ? [i + 1] : []))
// What holds a kelas so the API refuses Hapus (COHORT_IN_USE): its students, graduates or kelas kuliah (SAK-102)
export function cohortInUse(c: { studentCount: number; graduateCount: number; hasClasses: boolean }): string | null {
  const held = [c.studentCount > 0 && 'mahasiswa', c.graduateCount > 0 && 'lulusan', c.hasClasses && 'kelas kuliah'].filter((x): x is string => !!x)
  if (!held.length) return null
  const list = held.length > 1 ? `${held.slice(0, -1).join(', ')} dan ${held.at(-1)}` : held[0]
  return `Tidak bisa dihapus: kelas ini masih punya ${list}.`
}
// Only D3 ends with a tugas akhir in semester 6 (SPI, 2026-12-01; the API's PROGRAM_STRUCTURE)
export const hasTugasAkhir = (level: Level): boolean => level === 'd3'
// The three dosen who grade the ujian laporan magang and D3's tugas akhir, and the two exams (SPI, 2026-12-05)
export type GraderRole = components['schemas']['Grader']['role']
export const GRADER_ROLE_LABELS: Record<GraderRole, string> = { pembimbing: 'Pembimbing', penguji_1: 'Penguji 1', penguji_2: 'Penguji 2' }
export type Exam = components['schemas']['GradeBody']['exam']
export const EXAM_LABELS: Record<Exam, string> = { ujian_laporan: 'Nilai ujian laporan magang', tugas_akhir: 'Nilai tugas akhir' }
// A kelas mixes programs (SPI, 2026-11-27): the programs of the students in it, as the kelas list and page show them
// A kelas with no students now but graduates (Lulus ends the membership) says so, not that nobody was ever in it
export const programsLabel = (programs: Level[], graduates = 0) => (programs.length ? programs.map((l) => LEVEL_LABELS[l]).join(', ') : graduates ? 'Semua sudah lulus' : 'Belum ada mahasiswa')

export const STUDENT_STATUSES = ['in_house', 'training', 'cuti', 'keluar', 'lulus', 'naik_program'] as const
export type StudentStatus = (typeof STUDENT_STATUSES)[number]
// Cuti and Keluar: the student is away. Such a status is saved with its reason, and it stops a running magang
export const isAway = (status: string): boolean => status === 'cuti' || status === 'keluar'
// Lulus is reached by a laporan, never picked by hand
export const MANUAL_STATUSES = ['in_house', 'training', 'cuti', 'keluar'] as const satisfies readonly StudentStatus[]
export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = {
  in_house: 'In house',
  // Magang on screen (owner, 2026-11-28); the API value stays training
  training: 'Magang',
  cuti: 'Cuti',
  keluar: 'Keluar',
  lulus: 'Lulus',
  naik_program: 'Naik program',
}
export const STATUS_TONES: Record<StudentStatus, string> = {
  in_house: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  training: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
  cuti: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200',
  keluar: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
  lulus: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200',
  naik_program: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
}

// The wisuda word the API works out (spec §6.2); shown with a dot and the word, never colour alone
export const WISUDA_WORDS = ['belum_bayar', 'belum_lunas', 'terdaftar', 'tidak_ikut', 'menunggu', 'sudah_diwisuda', 'batal'] as const
type WisudaWord = (typeof WISUDA_WORDS)[number]
export const WISUDA_WORD_LABELS: Record<WisudaWord, string> = {
  belum_bayar: 'Belum bayar',
  belum_lunas: 'Biaya kuliah belum lunas',
  terdaftar: 'Terdaftar',
  tidak_ikut: 'Tidak ikut',
  menunggu: 'Menunggu gelombang wisuda berikutnya',
  sudah_diwisuda: 'Sudah diwisuda',
  batal: 'Batal wisuda',
}
// What each wisuda word means and what happens next, for the Wisuda page's legend
export const WISUDA_WORD_HELP: Record<WisudaWord, string> = {
  belum_bayar: 'Sudah Lulus dan masuk gelombang wisuda ini, tetapi biaya wisudanya belum ditandai bayar.',
  belum_lunas: 'Biaya wisuda sudah ditandai bayar, tetapi biaya kuliahnya di kasir belum lunas: belum bisa diwisuda sampai lunas.',
  terdaftar: 'Biaya wisuda sudah dibayar: ikut upacara gelombang ini.',
  tidak_ikut: 'Tidak ikut gelombang ini (alasannya dicatat); otomatis ikut gelombang wisuda berikutnya.',
  menunggu: 'Belum masuk gelombang yang terbuka: Lulus setelah pendaftarannya tutup, tidak hadir atau tidak ikut gelombang yang sudah ditutup, atau belum ada gelombang wisuda yang dibuka.',
  sudah_diwisuda: 'Hadir di upacara dan diwisuda; menjadi Alumni.',
  batal: 'Tidak akan diwisuda (alasannya dicatat). Ikutkan wisuda lagi mengembalikannya.',
}
const AMBER = 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
const EMERALD = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
const SKY = 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200'
export const WISUDA_WORD_TONES: Record<WisudaWord, string> = {
  belum_bayar: AMBER,
  belum_lunas: AMBER,
  terdaftar: EMERALD,
  sudah_diwisuda: EMERALD,
  tidak_ikut: SKY,
  menunggu: SKY,
  batal: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
}

// The Magang page's lists, one per magang state, in tab order
export const MAGANG_STATES = ['belum', 'sedang', 'menunggu_laporan', 'tugas_akhir', 'menunggu_lunas'] as const
export type MagangState = (typeof MAGANG_STATES)[number]
// The Nilai filter on the lists back from magang (the API's NilaiState)
export const NILAI_STATES = ['belum', 'gagal', 'lulus'] as const
export const NILAI_STATE_LABELS: Record<(typeof NILAI_STATES)[number], string> = {
  belum: 'Belum dinilai',
  gagal: 'Ada nilai 0',
  // Every nilai given so far passed: the ujian laporan magang once the laporan is in, D3's tugas akhir, and every mata kuliah taken
  lulus: 'Sudah dinilai, lulus',
}

export const MAGANG_LIST_LABELS: Record<MagangState, string> = {
  belum: 'Belum magang',
  sedang: 'Sedang magang',
  menunggu_laporan: 'Menunggu laporan',
  // D3 only: the laporan is in and its ujian laporan magang passed, the tugas akhir not yet (SPI, 2026-12-01; 2026-12-05)
  tugas_akhir: 'Tugas akhir',
  // The laporan is in: it waits for the nilai, biaya kuliah lunas and Luluskan (renamed from Menunggu lunas, 2026-11-28). A D3
  // waits here for its ujian laporan magang, moves to Tugas akhir once it passed, and comes back once the tugas akhir is in.
  menunggu_lunas: 'Laporan diterima',
}

export const ALUMNI_STATUSES = ['alumni', 'landbase', 'on_board'] as const
export type AlumniStatus = (typeof ALUMNI_STATUSES)[number]
export const ALUMNI_STATUS_LABELS: Record<AlumniStatus, string> = { alumni: 'Alumni', landbase: 'Landbase', on_board: 'Onboard' }
export const ALUMNI_TONES: Record<AlumniStatus, string> = {
  alumni: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  landbase: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200',
  on_board: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200',
}
export const GENDER_LABELS = { l: 'Laki-laki', p: 'Perempuan' } as const
export const PARTNER_TYPE_LABELS = { restaurant: 'Restoran', hotel: 'Hotel' } as const
// Akun login, from the account's password (Aktifkan akun login on the Mahasiswa list)
export const LOGIN_STATES = ['belum_aktif', 'menunggu', 'kedaluwarsa', 'aktif'] as const
type LoginState = (typeof LOGIN_STATES)[number]
export const LOGIN_STATE_LABELS: Record<LoginState, string> = { belum_aktif: 'Belum aktif', menunggu: 'Menunggu login', kedaluwarsa: 'Kedaluwarsa', aktif: 'Aktif' }
// Text colours (a line under the NIM): Kedaluwarsa needs Kirim ulang, so it stands out; Belum aktif is the usual start, so it stays quiet
export const LOGIN_STATE_TONES: Record<LoginState, string> = {
  belum_aktif: 'text-muted-foreground',
  menunggu: 'text-sky-700 dark:text-sky-300',
  kedaluwarsa: 'font-medium text-amber-700 dark:text-amber-300',
  aktif: 'text-emerald-700 dark:text-emerald-300',
}
export const PAYMENT_LABELS = { lunas: 'Lunas', belum: 'Belum lunas', belum_diisi: 'Belum diisi' } as const
export const TERM_KIND_LABELS = { ganjil: 'Ganjil', genap: 'Genap' } as const

// The value sets above, checked both ways against the API's generated types: a value the API adds or drops fails the build
// here, so a label never goes silently missing after `pnpm gen:api`.
type Api = components['schemas']
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type Assert<T extends true> = T
export type LabelsMatchApi = [
  Assert<Same<Level, Api['StudentSummary']['level']>>,
  Assert<Same<StudentStatus, Api['StudentSummary']['status']>>,
  Assert<Same<WisudaWord, Api['WisudaWord']>>,
  Assert<Same<MagangState, Api['MagangState']>>,
  Assert<Same<AlumniStatus, NonNullable<Api['StudentSummary']['alumni']>['status']>>,
]
