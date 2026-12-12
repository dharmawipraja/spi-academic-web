import { z } from 'zod'

export const userName = z.string().trim().min(1, 'Nama wajib diisi')
export const userEmail = z.email('Email tidak valid')

/**
 * Ubah Pengguna: an account with an email needs one; one without (a student imported with no email signs in with their
 * NIM) may leave the box empty, and the save then leaves email out (SAK-60)
 */
export const userEditSchema = (hadEmail: boolean) =>
  z.object({ name: userName, email: hadEmail ? userEmail : z.union([z.literal(''), userEmail]), isActive: z.boolean() })

export type UserEditValues = { name: string; email: string; isActive: boolean }

/** The PATCH body: an empty email is no change, not a new value */
export const userEditBody = ({ email, ...rest }: UserEditValues): { name: string; email?: string; isActive: boolean } => ({ ...rest, ...(email !== '' && { email }) })
