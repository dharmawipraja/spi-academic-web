import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { paths } from '@/lib/api/schema'
import { errorField } from '@/lib/student-form'
import { refreshStudentViews } from '@/lib/student-views'

export type StudentPatch = Omit<paths['/api/students/{id}']['patch']['requestBody']['content']['application/json'], 'version'>

// Saves part of one entry. onSuccess returns the refetch, so mutateAsync resolves once the page shows what was saved.
// The version is the one the form or dialog opened with (it mounts on Ubah), so a save over a colleague's newer change to
// the same field is refused (STUDENT_CHANGED); the page then refetches, so Batal and Ubah again start from their change.
export function useStudentPatch(student: { id: string; version?: string }) {
  const qc = useQueryClient()
  const [version] = useState(student.version)
  return useMutation({
    mutationFn: async (body: StudentPatch) => unwrap(await api.PATCH('/api/students/{id}', { params: { path: { id: student.id } }, body: { ...body, version } })),
    onSuccess: () => refreshStudentViews(qc),
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'STUDENT_CHANGED') void refreshStudentViews(qc)
    },
  })
}

// A refused save goes under its field (focused) when the card has that field; otherwise the message is for the card's error line
export function placeError<T extends FieldValues, V extends FieldValues>(e: unknown, form: UseFormReturn<T, unknown, V>, fields: readonly string[]): string | undefined {
  if (!(e instanceof ApiError)) return 'Terjadi kesalahan. Coba lagi.'
  const field = errorField(e, fields)
  if (!field) return e.message
  // A 422's message is about the whole request, so the field gets a short one of its own
  form.setError(field as Path<T>, { message: e.code === 'VALIDATION_ERROR' ? 'Isian ini tidak valid' : e.message }, { shouldFocus: true })
}
