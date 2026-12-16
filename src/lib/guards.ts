import { homePathForRoles, navItems, PORTALS, portalsForRoles, type PortalKey } from '@/lib/portals'
import { ROLE_LABELS, type Me, type Role } from '@/lib/roles'

export function safeRedirect(value: unknown): string | null {
  // Browsers read '/\host' like '//host', so a backslash second character is as foreign as a double slash. A URL parser
  // drops tab, CR and LF wherever they are ('/\t/host' is '//host'), and no page path holds a control character, so none passes.
  // eslint-disable-next-line no-control-regex -- the control characters are what this refuses
  return typeof value === 'string' && /^\/(?![/\\])[^\u0000-\u001f\u007f]*$/.test(value) ? value : null
}

const ALL_ROLES = Object.keys(ROLE_LABELS) as Role[]
const inPath = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`)

// search: the URL's query string ('?list=sedang'), kept on the way back from login; it may hold case-sensitive values
export function resolveAccess(me: Me | null, path: string, search = ''): { redirect: string } | null {
  // The router matches /Manajemen/Mahasiswa like /manajemen/mahasiswa, so the guard must too
  const pathname = path.toLowerCase()
  if (!me) return pathname === '/login' ? null : { redirect: `/login?redirect=${encodeURIComponent(pathname + search)}` }
  if (me.mustChangePassword) return pathname === '/ganti-password' ? null : { redirect: '/ganti-password' }
  const home = homePathForRoles(me.roles)
  if (pathname === '/login') return { redirect: home }
  const mine = portalsForRoles(me.roles)
  const portal = (Object.keys(PORTALS) as PortalKey[]).find((k) => inPath(pathname, PORTALS[k].path))
  if (!portal) return null
  if (!mine.includes(portal)) return { redirect: home }
  const allowed = navItems(portal, me.roles).map((i) => i.to)
  const denied = navItems(portal, ALL_ROLES).some((i) => inPath(pathname, i.to) && !allowed.includes(i.to))
  return denied ? { redirect: PORTALS[portal].path } : null
}
