import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { meQueryOptions } from '@/lib/auth'
import { resolveAccess } from '@/lib/guards'

export const Route = createFileRoute('/_auth')({
  beforeLoad: async ({ context, location }) => {
    const me = await context.queryClient.ensureQueryData(meQueryOptions)
    const r = resolveAccess(me, location.pathname, location.searchStr)
    if (r) throw redirect({ href: r.redirect })
    return { me: me! }
  },
  component: Outlet,
})
