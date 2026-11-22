import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CohortsPage } from '@/features/cohorts/cohorts-page'
import { INTAKE_WAVES, LEVELS } from '@/lib/labels'
import { listSearchShape, loose } from '@/lib/list-search'

const search = z.object({ page: listSearchShape.page, jurusanId: loose(z.string()), level: loose(z.enum(LEVELS)), wave: loose(z.enum(INTAKE_WAVES)), year: loose(z.string()) })

export const Route = createFileRoute('/_auth/manajemen/kelas/')({ validateSearch: (s) => search.parse(s), component: CohortsPage })
