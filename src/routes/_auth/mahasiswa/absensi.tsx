import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { AbsensiPage } from '@/features/me/absensi-page'
import { loose } from '@/lib/list-search'

const search = z.object({ termId: loose(z.string()) })

export const Route = createFileRoute('/_auth/mahasiswa/absensi')({ validateSearch: (s) => search.parse(s), component: AbsensiPage })
