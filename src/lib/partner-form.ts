import { z } from 'zod'

export const partnerFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Nama mitra wajib diisi'),
    type: z.string().min(1, 'Wajib dipilih').pipe(z.enum(['restaurant', 'hotel'])),
    startDate: z.string().min(1, 'Tanggal mulai wajib diisi'),
    endDate: z.string().min(1, 'Tanggal berakhir wajib diisi'),
    // Optional, as the API's; it stores blank as none
    address: z.string().trim().max(500, 'Alamat paling panjang 500 karakter').optional(),
    picName: z.string().trim().max(200, 'Nama PIC paling panjang 200 karakter').optional(),
  })
  // The same rule as the API's; date inputs give YYYY-MM-DD, which compares as text. Skipped while either is blank.
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, { path: ['endDate'], message: 'Tanggal berakhir tidak boleh sebelum tanggal mulai' })
export type PartnerFormInput = z.input<typeof partnerFormSchema>
export type PartnerFormValues = z.output<typeof partnerFormSchema>
