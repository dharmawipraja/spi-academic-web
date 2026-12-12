import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { KelasPage } from '@/features/cohorts/kelas-page'
import { loose } from '@/lib/list-search'

const search = z.object({ tab: loose(z.enum(['mahasiswa', 'mata-kuliah', 'jadwal', 'rekap-absensi'])), termId: loose(z.string()) })

export const Route = createFileRoute('/_auth/manajemen/kelas/$id')({
  validateSearch: (s) => search.parse(s),
  component: function Page() {
    return <KelasPage id={Route.useParams().id} />
  },
})
