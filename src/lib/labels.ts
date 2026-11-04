export const LEVELS = ['d1', 'd2', 'd3'] as const
export type Level = (typeof LEVELS)[number]
export const LEVEL_LABELS: Record<Level, string> = { d1: 'D1', d2: 'D2', d3: 'D3' }
// mirrors academic-api src/types.ts; the API enforces it
export const LEVEL_SEMESTERS: Record<Level, number> = { d1: 2, d2: 4, d3: 6 }

export const STUDENT_STATUS_LABELS = { aktif: 'Aktif', cuti: 'Cuti', lulus: 'Lulus', keluar: 'Keluar' } as const
export const TERM_KIND_LABELS = { ganjil: 'Ganjil', genap: 'Genap' } as const
