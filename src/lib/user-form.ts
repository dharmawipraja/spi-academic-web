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

/** Reset Kata Sandi's tick to email the new password: whether it can be ticked, whether it starts ticked, and why not */
export const resetEmailChoice = (user: { email: string | null; isActive: boolean }): { possible: boolean; ticked: boolean; hint: string | null } => {
  if (!user.email) return { possible: false, ticked: false, hint: 'Akun ini belum punya email. Berikan kata sandinya langsung.' }
  // The login refuses a switched-off account, so the email would only mislead
  if (!user.isActive) return { possible: true, ticked: false, hint: 'Akun ini nonaktif, jadi kata sandinya belum bisa dipakai masuk.' }
  return { possible: true, ticked: true, hint: null }
}
