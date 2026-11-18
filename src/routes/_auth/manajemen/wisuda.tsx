import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { WisudaPage } from '@/features/graduation/wisuda-page'
import { CANDIDATE_SORTS } from '@/lib/graduation'
import { WISUDA_WORDS } from '@/lib/labels'
import { listSearchShape, sortParam } from '@/lib/list-search'

// ?round=<id> opens a gelombang (Riwayat included), 'menunggu' or 'batal' open those lists; no round opens the open gelombang.
// ?word= is a chip. A hand-edited link drops what it can't read instead of breaking the page.
const search = z.object({
  round: z.string().optional().catch(undefined),
  // A closed gelombang also has Tidak hadir
  word: z.enum([...WISUDA_WORDS, 'tidak_hadir']).optional().catch(undefined),
  q: listSearchShape.q,
  sort: sortParam(CANDIDATE_SORTS),
  dir: listSearchShape.dir,
})

export const Route = createFileRoute('/_auth/manajemen/wisuda')({ validateSearch: (s) => search.parse(s), component: WisudaPage })
