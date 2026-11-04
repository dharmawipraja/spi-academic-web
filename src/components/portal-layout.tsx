import { Link, Outlet, useLocation, useRouteContext, useRouter } from '@tanstack/react-router'
import { ChevronsUpDown } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import { logout } from '@/lib/auth'
import { navItems, PORTALS, portalsForRoles, type PortalKey } from '@/lib/portals'

function PortalSidebar({ portal }: { portal: PortalKey }) {
  const { me } = useRouteContext({ from: '/_auth' })
  const router = useRouter()
  const { pathname } = useLocation()
  const { setOpenMobile } = useSidebar()
  const portals = portalsForRoles(me.roles)

  return (
    <Sidebar>
      <SidebarHeader>
        {portals.length > 1 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="justify-between">
                {PORTALS[portal].label}
                <ChevronsUpDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {portals.map((k) => (
                <DropdownMenuItem key={k} onSelect={() => { setOpenMobile(false); router.history.push(PORTALS[k].path) }}>
                  {PORTALS[k].label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <p className="px-2 py-1.5 text-sm font-medium">{PORTALS[portal].label}</p>
        )}
      </SidebarHeader>
      <SidebarContent>
        <SidebarMenu className="p-2">
          {navItems(portal, me.roles).map((item) => (
            <SidebarMenuItem key={item.to}>
              <SidebarMenuButton
                asChild
                isActive={item.to === PORTALS[portal].path ? pathname === item.to : pathname.startsWith(item.to)}
              >
                <Link to={item.to} onClick={() => setOpenMobile(false)}>
                  {item.label}
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="justify-between">
              <span className="truncate">{me.name}</span>
              <ChevronsUpDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>{me.name}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/ganti-password">Ganti Kata Sandi</Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={async () => {
                try {
                  await logout()
                  router.history.push('/login')
                } catch {
                  toast.error('Gagal keluar. Coba lagi.')
                }
              }}
            >
              Keluar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
  )
}

// The sidebar turns into a sheet below 768px; SidebarTrigger is its menu button.
export function PortalLayout({ portal }: { portal: PortalKey }) {
  return (
    <SidebarProvider>
      <PortalSidebar portal={portal} />
      <SidebarInset>
        <header className="flex h-12 items-center border-b px-4">
          <SidebarTrigger aria-label="Menu" />
        </header>
        <div className="p-4">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}

export function Dashboard() {
  const { me } = useRouteContext({ from: '/_auth' })
  return (
    <>
      <h1 className="text-xl font-semibold">Dashboard</h1>
      <p className="mt-2">Selamat datang, {me.name}</p>
    </>
  )
}
