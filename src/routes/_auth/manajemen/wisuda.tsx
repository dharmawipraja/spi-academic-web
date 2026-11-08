import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { WisudaPage } from '@/features/graduation/wisuda-page'

// ?round=<id> (or menunggu) opens that tab
const search = z.object({ round: z.string().optional().catch(undefined) })

export const Route = createFileRoute('/_auth/manajemen/wisuda')({ validateSearch: (s) => search.parse(s), component: WisudaPage })
