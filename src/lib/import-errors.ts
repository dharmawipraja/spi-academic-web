import { ApiError } from './api/client'

export type ImportRowError = { row: number; column?: string; message: string }

export function importErrors(e: unknown): ImportRowError[] | null {
  if (!(e instanceof ApiError) || e.code !== 'IMPORT_INVALID') return null
  const errors = (e.details as { errors?: ImportRowError[] } | undefined)?.errors
  return Array.isArray(errors) ? errors : null
}
