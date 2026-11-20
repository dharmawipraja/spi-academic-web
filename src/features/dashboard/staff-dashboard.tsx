import { api, unwrap } from '@/lib/api/client'
import { Button } from '@/components/ui/button'
import { formatRupiah, todayWita } from '@/lib/format'
import { useQuery } from '@tanstack/react-query'
import { Link, useRouteContext } from '@tanstack/react-router'
import { CheckCircle2Icon, ChevronRightIcon } from 'lucide-react'
import { toClashClass, useTermOfferings } from '@/features/offerings/use-term-offerings'
import { useSetupData } from '@/features/semester-setup/use-setup-data'
import { findClashes } from '@/lib/schedule'
import { nextTermCard, setupSteps } from '@/lib/semester-setup'

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col rounded-md border p-4">
      <h2 className="mb-2 text-sm font-medium">{title}</h2>
      {children}
    </section>
  )
}

const total = (q: { data?: { total: number } }) => q.data?.total ?? 0

type StatProps = { label: string; value: number; danger?: boolean; extra?: React.ReactNode }
const statClass = 'flex flex-col rounded-md border px-4 py-3 transition-colors hover:bg-muted/50'
function StatBody({ label, value, danger, extra }: StatProps) {
  return (
    <>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-lg font-semibold tabular-nums ${danger ? 'text-destructive' : ''}`}>{value}</span>
      {extra}
    </>
  )
}

// Staf Akademik's home: the student numbers, then the setup steps class generation depends on, in the order they're needed.
export function StaffDashboard() {
  const { me } = useRouteContext({ from: '/_auth' })
  const staf = me.roles.includes('staf_akademik')
  const one = { params: { query: { pageSize: 1 } } }

  const students = useQuery({ queryKey: ['students', 'dashboard'], enabled: staf, queryFn: async () => unwrap(await api.GET('/api/students', one)) })
  const jurusan = useQuery({ queryKey: ['jurusan', 'dashboard'], enabled: staf, queryFn: async () => unwrap(await api.GET('/api/jurusan', one)) })
  const packages = useQuery({ queryKey: ['curriculum-packages', 'dashboard'], enabled: staf, queryFn: async () => unwrap(await api.GET('/api/curriculum-packages', one)) })
  const cohorts = useQuery({ queryKey: ['cohorts', 'dashboard'], enabled: staf, queryFn: async () => unwrap(await api.GET('/api/cohorts', one)) })
  const dosen = useQuery({ queryKey: ['lecturers', 'dashboard'], enabled: staf, queryFn: async () => unwrap(await api.GET('/api/lecturers', one)) })
  const rooms = useQuery({ queryKey: ['rooms', 'dashboard'], enabled: staf, queryFn: async () => unwrap(await api.GET('/api/rooms', one)) })
  const terms = useQuery({
    queryKey: ['terms', 'all'],
    enabled: staf,
    queryFn: async () => unwrap(await api.GET('/api/terms', { params: { query: { pageSize: 100 } } })),
  })
  const active = terms.data?.items.find((t) => t.isActive)
  // The active term's classes, to say which still need a dosen or a jadwal, and which clash
  const termClasses = useTermOfferings(active?.id, staf)
  const card = nextTermCard(terms.data?.items ?? [], todayWita())
  const upcoming = card?.kind === 'siapkan' ? card.term : undefined
  const setup = useSetupData(upcoming?.id, staf && !!upcoming)

  const greeting = (
    <div>
      <h1 className="text-xl font-semibold">Beranda</h1>
      <p className="mt-2">Selamat datang, {me.name}</p>
    </div>
  )
  if (!staf) return greeting

  const counts = Object.fromEntries((students.data?.facets.status ?? []).map((f) => [f.value, f.count]))
  const magang = Object.fromEntries((students.data?.facets.magang ?? []).map((f) => [f.value, f.count]))
  const totals = students.data?.totals
  const live = (termClasses.data ?? []).filter((o) => !o.cancelled)
  const noDosen = live.filter((o) => !o.lecturers.length).length
  const noJadwal = live.filter((o) => !o.slots.length).length
  const clashes = findClashes(live.map(toClashClass)).length
  const todo = [noDosen && `${noDosen} mata kuliah belum ada dosen`, noJadwal && `${noJadwal} mata kuliah belum ada jadwal`, clashes && `${clashes} jadwal bentrok`].filter(Boolean).join(', ')
  const items = [
    { label: 'Jurusan', to: '/manajemen/jurusan', done: total(jurusan) > 0 },
    { label: 'Kurikulum', to: '/manajemen/kurikulum', done: total(packages) > 0 },
    { label: 'Kelas', to: '/manajemen/kelas', done: total(cohorts) > 0 },
    { label: 'Mahasiswa', to: '/manajemen/mahasiswa', done: total(students) > 0 },
    { label: 'Dosen', to: '/manajemen/pegawai', done: total(dosen) > 0 },
    { label: 'Ruang', to: '/manajemen/ruang', done: total(rooms) > 0 },
  ] as const
  const doneSteps = upcoming && setup.plan && setup.offerings ? setupSteps({ term: upcoming, plan: setup.plan, offerings: setup.offerings, anyActiveTerm: setup.anyActiveTerm }).filter((x) => x.done).length : undefined
  const loading = [students, jurusan, packages, cohorts, terms, dosen, rooms].some((q) => q.isLoading)

  return (
    <div className="flex flex-col gap-6">
      {greeting}
      {totals && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {/* The same number as the Mahasiswa list's Semua */}
          <Link to="/manajemen/mahasiswa" className={statClass}>
            <StatBody label="Mahasiswa" value={students.data?.total ?? 0} />
          </Link>
          <Link to="/manajemen/mahasiswa" search={{ status: ['in_house'] }} className={statClass}>
            <StatBody label="In house" value={counts.in_house ?? 0} />
          </Link>
          <Link to="/manajemen/magang" className={statClass}>
            <StatBody label="Sedang magang" value={magang.sedang ?? 0} />
          </Link>
          <Link to="/manajemen/magang" search={{ list: 'menunggu_laporan' }} className={statClass}>
            <StatBody label="Menunggu laporan" value={magang.menunggu_laporan ?? 0} />
          </Link>
          <Link to="/manajemen/magang" search={{ list: 'menunggu_lunas' }} className={statClass}>
            <StatBody label="Menunggu lunas" value={magang.menunggu_lunas ?? 0} />
          </Link>
          <Link to="/manajemen/mahasiswa" search={{ payment: ['belum'] }} className={statClass}>
            <StatBody
              label="Belum lunas"
              value={totals.belumLunas}
              danger={totals.belumLunas > 0}
              extra={
                <span className={`text-xs tabular-nums ${totals.outstanding > 0 ? 'text-destructive' : 'text-muted-foreground'}`}>
                  Total sisa bayar {formatRupiah(totals.outstanding)}
                </span>
              }
            />
          </Link>
        </div>
      )}
      {!loading && (
        <div className="grid gap-4 md:grid-cols-3">
          {items.some((i) => !i.done) && (
            <Card title="Data dasar">
              <ul className="divide-y rounded-md border">
                {items.map((i) => (
                  <li key={i.label}>
                    <Link to={i.to} className="flex items-center gap-3 px-4 py-2 text-sm transition-colors hover:bg-muted/50">
                      {i.done ? <CheckCircle2Icon aria-label="Selesai" className="size-4 shrink-0 text-green-700 dark:text-green-400" /> : <span className="size-4 shrink-0 rounded-full border" />}
                      <span className={`flex-1 ${i.done ? 'text-muted-foreground' : 'font-medium'}`}>{i.label}</span>
                      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {card?.kind === 'siapkan' && (
            <Card title={`Siapkan ${card.term.name}`}>
              <p className="text-sm text-muted-foreground">{doneSteps === undefined ? 'Memuat langkah' : `${doneSteps} dari 6 langkah`}</p>
              <Button asChild className="mt-3 self-start">
                <Link to="/manajemen/semester/$id" params={{ id: card.term.id }}>Lanjutkan</Link>
              </Button>
            </Card>
          )}
          {card?.kind === 'saatnya' && (
            <Card title="Saatnya menyiapkan semester berikutnya">
              <p className="text-sm text-muted-foreground">Semester berjalan sebentar lagi berakhir.</p>
              <Button asChild className="mt-3 self-start">
                <Link to="/manajemen/semester" search={{ baru: true }}>Siapkan</Link>
              </Button>
            </Card>
          )}
          {active && todo && (
            <Card title="Semester berjalan">
              <p className="text-sm text-muted-foreground">{todo}</p>
              <Button asChild variant="outline" className="mt-3 self-start">
                <Link to="/manajemen/semester/$id" params={{ id: active.id }}>Buka</Link>
              </Button>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
