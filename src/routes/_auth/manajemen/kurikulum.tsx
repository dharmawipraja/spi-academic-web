import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CurriculumBoard } from '@/features/curriculum/curriculum-board'
import { loose } from '@/lib/list-search'

// The jurusan and program shown live in the URL, so a refresh, Back or a shared link keeps them
const search = z.object({ jurusanId: loose(z.string()), level: loose(z.enum(['d1', 'd2', 'd3'])) })

export const Route = createFileRoute('/_auth/manajemen/kurikulum')({ validateSearch: (s) => search.parse(s), component: CurriculumBoard })
