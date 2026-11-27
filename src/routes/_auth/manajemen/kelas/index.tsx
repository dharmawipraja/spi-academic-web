import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CohortsPage } from '@/features/cohorts/cohorts-page'
import { INTAKE_WAVES } from '@/lib/labels'
import { listSearchShape, loose, sortParam } from '@/lib/list-search'

const search = z.object({ sort: sortParam(['label', 'angkatan', 'currentSemester', 'studentCount']), dir: listSearchShape.dir, page: listSearchShape.page, jurusanId: loose(z.string()), wave: loose(z.enum(INTAKE_WAVES)), year: loose(z.string()) })

export const Route = createFileRoute('/_auth/manajemen/kelas/')({ validateSearch: (s) => search.parse(s), component: CohortsPage })
