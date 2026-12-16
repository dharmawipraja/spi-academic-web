import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, unwrap } from '@/lib/api/client'
import { useAllTerms } from '@/features/terms/use-all-terms'
import { restoredMessage } from '@/lib/restored-message'
import { generateSummary } from '@/lib/semester-setup'

/**
 * Everything the Kelas page reads for kelas `id`: the kelas, the terms and the one shown (?termId, else the running one,
 * else the newest), that term's plan row and classes for the kelas, its jurusan's kurikulum and its students. The
 * query keys are the ones other pages invalidate; below it, the writes that change them.
 */
export function useKelasData(id: string, termIdParam: string | undefined) {
  // shortcut: finds the kelas in the first 100 of the list, add GET /cohorts/{id} if there are ever more kelas
  const cohorts = useQuery({
    queryKey: ['cohorts', 'kelas-page'],
    queryFn: async () => unwrap(await api.GET('/api/cohorts', { params: { query: { page: 1, pageSize: 100 } } })),
  })
  const kelas = cohorts.data?.items.find((c) => c.id === id)
  // shortcut: terms come from the first 100 of the list, newest first
  const terms = useAllTerms()
  const termList = terms.data?.items
  const term = termList?.find((t) => t.id === termIdParam) ?? termList?.find((t) => t.isActive) ?? termList?.[0]
  const termId = term?.id

  const plan = useQuery({
    queryKey: ['class-offerings', 'plan', termId],
    enabled: !!termId,
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/plan', { params: { query: { termId: termId as string } } })),
  })
  const offerings = useQuery({
    queryKey: ['class-offerings', termId, 'kelas', id],
    enabled: !!termId,
    queryFn: async () => {
      // shortcut: one page of 100 classes for one kelas; a kelas has a few dozen at most
      const r = unwrap(await api.GET('/api/class-offerings', { params: { query: { termId: termId as string, cohortId: id, page: 1, pageSize: 100 } } }))
      return r.items
    },
  })
  // The kurikulum of the kelas's jurusan, to say which programs each kelas kuliah is for when the kelas mixes programs
  const jurusanId = kelas?.jurusan.id
  const packages = useQuery({
    queryKey: ['curriculum-packages', 'jurusan', jurusanId],
    // Not for a kelas that's gone: the page says so, without a stray error toast
    enabled: !!kelas,
    queryFn: async () => unwrap(await api.GET('/api/curriculum-packages', { params: { query: { jurusanId: jurusanId as string, pageSize: 100 } } })).items,
  })
  const students = useQuery({
    queryKey: ['students', 'kelas', id],
    queryFn: async () => unwrap(await api.GET('/api/students', { params: { query: { kelas: [id], pageSize: 100 } } })),
  })

  return { cohorts, kelas, terms, termList, term, plan, planRow: plan.data?.items.find((r) => r.cohort.id === id), offerings, packages, students }
}

// After Buat kelas kuliah or Pulihkan: the kelas's classes and the kelas list's counts change
export function refreshKelasClasses(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['class-offerings'] })
  qc.invalidateQueries({ queryKey: ['cohorts'] })
}

// Buat kelas kuliah for one kelas: its classes for the term, from the kurikulum of the semester given
export function useGenerateClasses(termId: string | undefined, cohortId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (semester: number) =>
      unwrap(await api.POST('/api/class-offerings/generate', { body: { termId: termId as string, cohorts: [{ cohortId, semester }] } })),
    onSuccess: ({ items }) => {
      refreshKelasClasses(qc)
      const { summary, skips } = generateSummary(items)
      if (summary) toast.success(summary)
      if (skips.length) toast.error(skips.join('\n'), { className: 'whitespace-pre-line' })
    },
    onError: (e) => toast.error(e.message),
  })
}

// Pulihkan only: Batalkan opens the class page, which says when a Lulus student's nilai keeps it (SAK-33)
export function useRestoreOffering() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (offeringId: string) => unwrap(await api.POST('/api/class-offerings/{id}/restore', { params: { path: { id: offeringId } } })),
    onSuccess: (r) => {
      toast.success(restoredMessage(r))
      refreshKelasClasses(qc)
    },
    onError: (e) => toast.error(e.message),
  })
}
