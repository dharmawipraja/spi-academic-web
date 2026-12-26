import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, unwrap } from '@/lib/api/client'
import { generateSummary } from '@/lib/semester-setup'

// After Buat kelas kuliah or Pulihkan: the kelas's classes and the kelas list's counts change
export function refreshKelasClasses(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['class-offerings'] })
  qc.invalidateQueries({ queryKey: ['cohorts'] })
}

/** Buat kelas kuliah, from Siapkan semester (several kelas) and the Kelas page (one): each kelas's classes for the term, from the kurikulum of the semester given */
export function useGenerateClasses(termId: string | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (cohorts: { cohortId: string; semester: number }[]) =>
      unwrap(await api.POST('/api/class-offerings/generate', { body: { termId: termId as string, cohorts } })),
    onSuccess: ({ items }) => {
      refreshKelasClasses(qc)
      const { summary, skips } = generateSummary(items)
      if (summary) toast.success(summary)
      if (skips.length) toast.error(skips.join('\n'), { className: 'whitespace-pre-line' })
    },
    onError: (e) => toast.error(e.message),
  })
}
