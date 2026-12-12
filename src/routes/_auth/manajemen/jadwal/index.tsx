import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { OfferingsPage } from '@/features/offerings/offerings-page'
import { listSearchShape, loose, sortParam } from '@/lib/list-search'

const search = z.object({ sort: sortParam(['course', 'kelas', 'studentCount', 'nilai']), dir: listSearchShape.dir, page: listSearchShape.page, termId: loose(z.string()), cohortId: loose(z.string()), view: loose(z.enum(['daftar'])), incomplete: loose(z.enum(['1'])), week: loose(z.string()) })

export const Route = createFileRoute('/_auth/manajemen/jadwal/')({ validateSearch: (s) => search.parse(s), component: OfferingsPage })
