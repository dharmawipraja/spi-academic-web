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
// A kelas mixes programs (SPI, 2026-11-27): the programs of the students in it, as the kelas list and page show them
// A kelas with no students now but graduates (Lulus ends the membership) says so, not that nobody was ever in it
export const programsLabel = (programs: Level[], graduates = 0) => (programs.length ? programs.map((l) => LEVEL_LABELS[l]).join(', ') : graduates ? 'Semua sudah lulus' : 'Belum ada mahasiswa')

export const STUDENT_STATUSES = ['in_house', 'training', 'cuti', 'keluar', 'lulus', 'naik_program'] as const
export type StudentStatus = (typeof STUDENT_STATUSES)[number]
// Lulus is reached by a laporan, never picked by hand
export const MANUAL_STATUSES = ['in_house', 'training', 'cuti', 'keluar'] as const satisfies readonly StudentStatus[]
export const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = {
  in_house: 'In house',
  training: 'Training',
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
export type WisudaWord = (typeof WISUDA_WORDS)[number]
export const WISUDA_WORD_LABELS: Record<WisudaWord, string> = {
  belum_bayar: 'Belum bayar',
  belum_lunas: 'Biaya kuliah belum lunas',
  terdaftar: 'Terdaftar',
  tidak_ikut: 'Tidak ikut',
  menunggu: 'Menunggu gelombang berikutnya',
  sudah_diwisuda: 'Sudah diwisuda',
  batal: 'Batal wisuda',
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

// The Magang page's lists, one per magang state
export const MAGANG_STATES = ['belum', 'sedang', 'menunggu_laporan', 'menunggu_lunas'] as const
export type MagangState = (typeof MAGANG_STATES)[number]
export const MAGANG_LIST_LABELS: Record<MagangState, string> = {
  belum: 'Belum magang',
  sedang: 'Sedang magang',
  menunggu_laporan: 'Menunggu laporan',
  menunggu_lunas: 'Menunggu lunas',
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
