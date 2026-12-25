import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { rowSaver } from '@/lib/row-saves'

type Lecturer = components['schemas']['ClassOffering']['lecturers'][number]
type ClassDosen = { id: string; lecturers: Lecturer[] }

/**
 * The one save of a class's dosen, for the class page and Pilih dosen: every pick or removal is saved at once. Each
 * class's saves run in turn, each sending the list it builds on as `before` (lib/row-saves.ts). `dosenOf` is the class's
 * dosen as picked on screen, and the server's again once its last save has settled, failed or not.
 */
export function useSaveLecturers() {
  const qc = useQueryClient()
  const [picked, setPicked] = useState<Record<string, Lecturer[]>>({})
  // A mutation, not a bare call, so a server error reaches Sentry as any other save's does (lib/auth.ts)
  const { mutateAsync } = useMutation({
    mutationFn: async (v: { id: string; userIds: string[]; before: string[] }) =>
      unwrap(await api.PUT('/api/class-offerings/{id}/lecturers', { params: { path: { id: v.id } }, body: { userIds: v.userIds, before: v.before } })),
  })
  const [saveRow] = useState(() =>
    rowSaver({
      put: (id, userIds, before) => mutateAsync({ id, userIds, before }),
      onError: (e) => {
        toast.error(e instanceof Error ? e.message : 'Terjadi kesalahan. Coba lagi.')
        // A dosen switched off meanwhile (NOT_A_LECTURER) must drop out of the picker; STALE_CLASS reloads the class below
        void qc.invalidateQueries({ queryKey: ['lecturers'] })
      },
      settled: () => qc.invalidateQueries({ queryKey: ['class-offerings'] }),
      idle: (id) =>
        setPicked((p) => {
          const rest = { ...p }
          delete rest[id]
          return rest
        }),
    }),
  )
  return {
    dosenOf: (o: ClassDosen) => picked[o.id] ?? o.lecturers,
    saving: (o: ClassDosen) => o.id in picked,
    save: (o: ClassDosen, next: Lecturer[]) => {
      setPicked((p) => ({ ...p, [o.id]: next }))
      void saveRow(o.id, next.map((l) => l.id), o.lecturers.map((l) => l.id))
    },
  }
}
