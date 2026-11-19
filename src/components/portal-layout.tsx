import { Link, Outlet, useLocation, useRouteContext, useRouter } from '@tanstack/react-router'
import {
  BookOpen,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronsUpDown,
  ClipboardList,
  Award,
  GraduationCap,
  Handshake,
  Layers,
  LayoutDashboard,
  type LucideIcon,
  MapPinned,
  Presentation,
  ScrollText,
  UserCog,
  Users,
} from 'lucide-react'
import { useState } from 'react'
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
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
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
import { navGroups, navItems, PORTALS, portalsForRoles, type PortalKey } from '@/lib/portals'

const readOpen = (name: string): boolean => {
  try {
    return localStorage.getItem(`nav-group:${name}`) !== 'closed'
  } catch {
    return true
  }
}

function NavSection({ name, children }: { name: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(() => readOpen(name))
  const toggle = () => {
    setOpen(!open)
    try {
      localStorage.setItem(`nav-group:${name}`, open ? 'closed' : 'open')
    } catch {
      // storage unavailable: the fold just won't be remembered
    }
  }
  return (
    <SidebarGroup>
      <SidebarGroupLabel asChild>
        <button type="button" aria-expanded={open} onClick={toggle} className="justify-between">
          {name}
          <ChevronDown className={`transition-transform duration-200 ${open ? '' : '-rotate-90'}`} />
        </button>
      </SidebarGroupLabel>
      {open && <SidebarGroupContent>{children}</SidebarGroupContent>}
    </SidebarGroup>
  )
}

// A portal's root path is its Dashboard.
const NAV_ICONS: Record<string, LucideIcon> = {
  '/manajemen/mahasiswa': GraduationCap,
  '/manajemen/magang': MapPinned,
  '/manajemen/wisuda': Award,
  '/manajemen/mitra': Handshake,
  '/manajemen/kelas': Users,
  '/manajemen/kelas-kuliah': Presentation,
  '/manajemen/mata-kuliah': BookOpen,
  '/manajemen/kurikulum': Layers,
  '/manajemen/semester': CalendarRange,
  '/manajemen/jurusan': Building2,
  '/manajemen/pegawai': BriefcaseBusiness,
  '/manajemen/pengguna': UserCog,
  '/manajemen/audit': ScrollText,
  '/dosen/jadwal': CalendarDays,
  '/dosen/kelas': Presentation,
  '/dosen/magang': MapPinned,
  '/mahasiswa/krs': ClipboardList,
  '/mahasiswa/jadwal': CalendarDays,
}

function NavIcon({ to }: { to: string }) {
  const Icon = to.split('/').filter(Boolean).length === 1 ? LayoutDashboard : NAV_ICONS[to]
  return Icon ? <Icon /> : null
}

function Identity({ portal }: { portal: PortalKey }) {
  return (
    <>
      <img src="/spi-logo.webp" alt="" className="h-8 w-auto shrink-0" />
      <span className="grid flex-1 text-left leading-tight">
        <span className="truncate font-medium">SPI Portal</span>
        <span className="truncate text-xs text-sidebar-foreground/70">{PORTALS[portal].label}</span>
      </span>
    </>
  )
}

function PortalSidebar({ portal }: { portal: PortalKey }) {
  const { me } = useRouteContext({ from: '/_auth' })
  const router = useRouter()
  const { pathname } = useLocation()
  const { setOpenMobile } = useSidebar()
  const portals = portalsForRoles(me.roles)

  return (
    <Sidebar>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            {portals.length > 1 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton size="lg">
                    <Identity portal={portal} />
                    <ChevronsUpDown className="ml-auto" />
                  </SidebarMenuButton>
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
              <div className="flex h-12 items-center gap-2 p-2 text-sm">
                <Identity portal={portal} />
              </div>
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {navGroups(navItems(portal, me.roles)).map(({ group, items }) => {
          const menu = (
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton
                    asChild
                    isActive={item.to === PORTALS[portal].path ? pathname === item.to : pathname === item.to || pathname.startsWith(item.to + '/')}
                  >
                    <Link to={item.to} onClick={() => setOpenMobile(false)}>
                      <NavIcon to={item.to} />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          )
          return group ? (
            <NavSection key={group} name={group}>
              {menu}
            </NavSection>
          ) : (
            <SidebarGroup key="top">{menu}</SidebarGroup>
          )
        })}
      </SidebarContent>
      <SidebarFooter>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="justify-between hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-expanded:bg-sidebar-accent aria-expanded:text-sidebar-accent-foreground">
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
      {/* min-w-0: a wide table scrolls inside its own box instead of stretching the whole page past the window */}
      <SidebarInset className="min-w-0">
        {/* Sticks as a translucent bar, so the menu button stays in reach down a long list (on a phone it is the only way to
            the menu). z-30: above the table header and the bottom bars, below dialogs. Solid when transparency is reduced. */}
        <header className="sticky top-0 z-30 flex h-12 items-center border-b bg-background/80 px-4 backdrop-blur-md [@media(prefers-reduced-transparency:reduce)]:bg-background [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none">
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
