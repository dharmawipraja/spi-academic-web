import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { OfferingsPage } from '@/features/offerings/offerings-page'
import { listSearchShape, loose } from '@/lib/list-search'

const search = z.object({ page: listSearchShape.page, termId: loose(z.string()), cohortId: loose(z.string()), view: loose(z.enum(['kalender'])) })

export const Route = createFileRoute('/_auth/manajemen/kelas-kuliah/')({ validateSearch: (s) => search.parse(s), component: OfferingsPage })
