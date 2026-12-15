import { z } from 'zod'

// A mata kuliah's own fields, the same on Mata kuliah and on the kurikulum's Tambah mata kuliah
export const courseFields = z.object({
  code: z.string().trim().min(1, 'Kode mata kuliah wajib diisi'),
  name: z.string().trim().min(1, 'Nama bahasa Inggris wajib diisi'),
  nameIndonesian: z.string().trim().min(1, 'Nama bahasa Indonesia wajib diisi'),
  sks: z.coerce.number().int('SKS harus bilangan bulat').min(1, 'SKS harus angka 1 sampai 20').max(20, 'SKS harus angka 1 sampai 20'),
})

export const COURSE_FIELD_LABELS = { code: 'Kode mata kuliah', name: 'Nama (bahasa Inggris)', nameIndonesian: 'Nama (bahasa Indonesia)', sks: 'SKS' } as const
