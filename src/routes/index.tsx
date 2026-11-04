import { createFileRoute, redirect } from '@tanstack/react-router'
import { meQueryOptions } from '@/lib/auth'
import { resolveAccess } from '@/lib/guards'
import { homePathForRoles } from '@/lib/portals'

export const Route = createFileRoute('/')({
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions)
    const r = resolveAccess(me, '/')
    throw redirect({ href: r?.redirect ?? homePathForRoles(me!.roles) })
  },
})
