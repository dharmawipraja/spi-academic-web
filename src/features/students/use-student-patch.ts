import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { paths } from '@/lib/api/schema'
import { errorField } from '@/lib/student-form'

export type StudentPatch = paths['/api/students/{id}']['patch']['requestBody']['content']['application/json']

// Saves part of one entry. onSuccess returns the refetch, so mutateAsync resolves once the page shows what was saved
export function useStudentPatch(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: StudentPatch) => unwrap(await api.PATCH('/api/students/{id}', { params: { path: { id } }, body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['students'] }),
  })
}

// A refused save goes under its field (focused) when the card has that field; otherwise the message is for the card's error line
export function placeError<T extends FieldValues, V extends FieldValues>(e: unknown, form: UseFormReturn<T, unknown, V>, fields: readonly string[]): string | undefined {
  if (!(e instanceof ApiError)) return e instanceof Error ? e.message : 'Terjadi kesalahan. Coba lagi.'
  const field = errorField(e, fields)
  if (!field) return e.message
  // A 422's message is about the whole request, so the field gets a short one of its own
  form.setError(field as Path<T>, { message: e.code === 'VALIDATION_ERROR' ? 'Isian ini tidak valid' : e.message }, { shouldFocus: true })
}
