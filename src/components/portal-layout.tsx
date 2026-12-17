import { Link, Outlet, useLocation, useRouteContext, useRouter } from '@tanstack/react-router'
import {
  Award,
  BookOpen,
  BookOpenCheck,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronsUpDown,
  ClipboardCheck,
  ClipboardList,
  DoorOpen,
  FileCog,
  GraduationCap,
  Handshake,
  IdCard,
  Layers,
  LayoutDashboard,
  ListChecks,
  MapPinned,
  Presentation,
  ScrollText,
  UserCog,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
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
import { TooltipProvider } from '@/components/ui/tooltip'
import { SpiLogo } from '@/components/spi-logo'
import { logout } from '@/lib/auth'
import { isNavActive, navGroups, navItems, PORTALS, portalsForRoles, type PortalKey } from '@/lib/portals'

const readOpen = (name: string): boolean => {
  try {
    return localStorage.getItem(`nav-group:${name}`) !== 'closed'
  } catch {
    return true
  }
}

function NavSection({ name, active, children }: { name: string; active: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(() => active || readOpen(name))
  const id = useId()
  // Loading or arriving on one of its pages unfolds the group, so the menu never hides where you are
  const [wasActive, setWasActive] = useState(active)
  if (active !== wasActive) {
    setWasActive(active)
    if (active) setOpen(true)
  }
  // Collapsed to icons, the group label is hidden, so a folded group's pages would be out of reach
  const { state, isMobile } = useSidebar()
  const iconsOnly = state === 'collapsed' && !isMobile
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
        <button type="button" aria-expanded={open} aria-controls={id} onClick={toggle} className="justify-between">
          {name}
          <ChevronDown className={`transition-transform duration-200 ${open ? '' : '-rotate-90'}`} />
        </button>
      </SidebarGroupLabel>
      <SidebarGroupContent id={id} hidden={!open && !iconsOnly}>
        {children}
      </SidebarGroupContent>
    </SidebarGroup>
  )
}

// A portal's root path is its Beranda.
const NAV_ICONS: Record<string, LucideIcon> = {
  '/manajemen/mahasiswa': GraduationCap,
  '/manajemen/magang': MapPinned,
  '/manajemen/wisuda': Award,
  '/manajemen/mitra': Handshake,
  '/manajemen/kelas': Users,
  '/manajemen/jadwal': Presentation,
  '/manajemen/ruang': DoorOpen,
  '/manajemen/mata-kuliah': BookOpen,
  '/manajemen/kurikulum': Layers,
  '/manajemen/semester': CalendarRange,
  '/manajemen/jurusan': Building2,
  '/manajemen/pegawai': BriefcaseBusiness,
  '/manajemen/pengaturan-dokumen': FileCog,
  '/manajemen/pengguna': UserCog,
  '/manajemen/audit': ScrollText,
  '/dosen/jadwal': CalendarDays,
  '/dosen/kelas': Presentation,
  '/dosen/magang': MapPinned,
  '/dosen/nilai': ClipboardCheck,
  '/mahasiswa/krs': ClipboardList,
  '/mahasiswa/jadwal': CalendarDays,
  '/mahasiswa/absensi': ListChecks,
  '/mahasiswa/nilai': BookOpenCheck,
  '/mahasiswa/data-diri': IdCard,
}

function NavIcon({ to }: { to: string }) {
  const Icon = to.split('/').filter(Boolean).length === 1 ? LayoutDashboard : NAV_ICONS[to]
  return Icon ? <Icon /> : null
}

function Identity({ portal }: { portal: PortalKey }) {
  return (
    <>
      <SpiLogo variant="mark" height={32} alt="" className="h-8 w-auto shrink-0 object-contain group-data-[collapsible=icon]:w-8" />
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
    <Sidebar collapsible="icon">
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
                    <DropdownMenuItem key={k} onSelect={() => { setOpenMobile(false); void router.navigate({ href: PORTALS[k].path }) }}>
                      {PORTALS[k].label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="flex h-12 items-center gap-2 overflow-hidden p-2 text-sm group-data-[collapsible=icon]:p-0">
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
                    tooltip={item.label}
                    isActive={isNavActive(item.to, pathname, PORTALS[portal].path)}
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
            <NavSection key={group} name={group} active={items.some((i) => isNavActive(i.to, pathname, PORTALS[portal].path))}>
              {menu}
            </NavSection>
          ) : (
            <SidebarGroup key="top">{menu}</SidebarGroup>
          )
        })}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton aria-label={`Akun ${me.name}`}>
              <UserRound />
              <span className="truncate">{me.name}</span>
              <ChevronsUpDown className="ml-auto" />
            </SidebarMenuButton>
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
                  await router.navigate({ href: '/login' })
                } catch {
                  toast.error('Gagal keluar. Coba lagi.')
                }
              }}
            >
              Keluar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}

// The sidebar turns into a sheet below 768px; SidebarTrigger is its menu button. From 768px it collapses to icons (Ctrl/Cmd+B).
export function PortalLayout({ portal }: { portal: PortalKey }) {
  return (
    // The sidebar writes sidebar_state when toggled; reading it back keeps it collapsed across reloads
    <SidebarProvider defaultOpen={!document.cookie.split('; ').includes('sidebar_state=false')}>
      <TooltipProvider>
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
      </TooltipProvider>
    </SidebarProvider>
  )
}

export function Dashboard() {
  const { me } = useRouteContext({ from: '/_auth' })
  return (
    <>
      <h1 className="text-xl font-semibold">Beranda</h1>
      <p className="mt-2">Selamat datang, {me.name}</p>
    </>
  )
}
