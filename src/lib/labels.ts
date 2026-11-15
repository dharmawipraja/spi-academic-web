export const LEVELS = ['d1', 'd2', 'd3'] as const
export type Level = (typeof LEVELS)[number]
export const LEVEL_LABELS: Record<Level, string> = { d1: 'D1', d2: 'D2', d3: 'D3' }
// mirrors academic-api src/types.ts; the API enforces it
export const LEVEL_SEMESTERS: Record<Level, number> = { d1: 2, d2: 4, d3: 6 }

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

export const WISUDA_STATUSES = ['bisa_wisuda', 'wisuda', 'tidak_ikut', 'keluar_wisuda'] as const
export type WisudaStatus = (typeof WISUDA_STATUSES)[number]
export const WISUDA_STATUS_LABELS: Record<WisudaStatus, string> = {
  bisa_wisuda: 'Bisa wisuda',
  wisuda: 'Wisuda',
  tidak_ikut: 'Tidak ikut',
  keluar_wisuda: 'Keluar wisuda',
}
export const WISUDA_TONES: Record<WisudaStatus, string> = {
  bisa_wisuda: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  wisuda: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200',
  tidak_ikut: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
  keluar_wisuda: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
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
