import { z } from 'zod'
import type { components } from '@/lib/api/schema'
import { todayWita } from './format'
import { ALUMNI_STATUSES } from './labels'

type Body = components['schemas']['AlumniStatusBody']

export const alumniFormSchema = z
  .object({
    alumniStatus: z.enum(ALUMNI_STATUSES),
    workplace: z.string().trim(),
    // Today or earlier, from 2000 on, like the study status's Sejak (the owner, 2026-11-14)
    since: z
      .string()
      .min(1, 'Tanggal wajib diisi')
      .refine((d) => d === '' || d >= '2000-01-01', 'Tanggal Sejak paling awal 1 Januari 2000; periksa tahunnya')
      .refine((d) => d <= todayWita(), 'Tanggal Sejak tidak boleh melewati hari ini'),
  })
  .superRefine((v, ctx) => {
    if (v.alumniStatus !== 'alumni' && v.workplace === '') ctx.addIssue({ code: 'custom', path: ['workplace'], message: 'Tempat kerja wajib diisi' })
  })

export type AlumniFormInput = z.input<typeof alumniFormSchema>
export type AlumniFormValues = z.output<typeof alumniFormSchema>

// Alumni has no workplace, so one typed before switching to it is dropped
export const alumniBody = (v: AlumniFormValues, target: Body['target']): Body => ({
  target,
  alumniStatus: v.alumniStatus,
  workplace: v.alumniStatus === 'alumni' ? null : v.workplace,
  since: v.since,
})
