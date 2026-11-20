import { api, unwrap } from '@/lib/api/client'
import { formatRupiah } from '@/lib/format'
import { useQuery } from '@tanstack/react-query'
import { Link, useRouteContext } from '@tanstack/react-router'
import { CheckCircle2Icon, ChevronRightIcon } from 'lucide-react'
import { toClashClass, useTermOfferings } from '@/features/offerings/use-term-offerings'
import { findClashes } from '@/lib/schedule'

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
  const courses = useQuery({ queryKey: ['courses', 'dashboard'], enabled: staf, queryFn: async () => unwrap(await api.GET('/api/courses', one)) })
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
  const term = active ?? terms.data?.items[0]
  // The active term's classes, to say which still need a dosen or a jadwal, and which clash
  const termClasses = useTermOfferings(active?.id, staf)
  const offerings = useQuery({
    queryKey: ['class-offerings', 'dashboard', term?.id],
    enabled: staf && !!term,
    queryFn: async () => unwrap(await api.GET('/api/class-offerings', { params: { query: { termId: term!.id, pageSize: 1 } } })),
  })

  const greeting = (
    <div>
      <h1 className="text-xl font-semibold">Dashboard</h1>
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
  const todo = [noDosen && `${noDosen} belum ada dosen`, noJadwal && `${noJadwal} belum ada jadwal`, clashes && `${clashes} jadwal bentrok`].filter(Boolean).join(', ')
  const steps = [
    { label: 'Mata Kuliah', to: '/manajemen/mata-kuliah', done: total(courses) > 0, note: 'Daftar mata kuliah dengan SKS dan bobot nilai' },
    { label: 'Paket Kurikulum', to: '/manajemen/kurikulum', done: total(packages) > 0, note: 'Mata kuliah per jurusan, program dan semester' },
    { label: 'Kelas', to: '/manajemen/kelas', done: total(cohorts) > 0, note: 'Kelas per jurusan, program dan angkatan' },
    { label: 'Mahasiswa', to: '/manajemen/mahasiswa', done: total(students) > 0, note: 'Mahasiswa In house perlu punya kelas agar ikut kelas kuliah' },
    { label: 'Dosen', to: '/manajemen/pegawai', done: total(dosen) > 0, note: 'Akun pegawai dengan peran Dosen, untuk mengajar dan membimbing magang' },
    { label: 'Ruang', to: '/manajemen/ruang', done: total(rooms) > 0, note: 'Ruang kelas, dapur dan lab yang dipilih di jadwal' },
    { label: 'Semester aktif', to: '/manajemen/semester', done: !!active, note: active ? `Semester aktif: ${active.name}` : 'Tambahkan semesternya, lalu Aktifkan' },
    { label: 'Kelas Kuliah', to: '/manajemen/kelas-kuliah', done: !!active && total(offerings) > 0, note: 'Buat kelas kuliah untuk semester aktif dari Paket Kurikulum' },
    {
      label: 'Dosen dan jadwal',
      to: '/manajemen/kelas-kuliah',
      done: live.length > 0 && !todo,
      note: live.length ? (todo ? `Kelas kuliah semester ini: ${todo}` : 'Semua kelas kuliah semester ini punya dosen dan jadwal') : 'Atur dosen dan jadwal setiap kelas kuliah',
    },
  ]
  const loading = [students, courses, packages, cohorts, terms, dosen, rooms].some((q) => q.isLoading)
  const doneCount = steps.filter((s) => s.done).length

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
      {!loading && doneCount < steps.length && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">Persiapan semester</h2>
            <span className="text-sm tabular-nums text-muted-foreground">
              {doneCount} dari {steps.length} selesai
            </span>
          </div>
          <ol className="divide-y rounded-md border">
            {steps.map((s, i) => (
              <li key={s.label}>
                <Link to={s.to} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50">
                  {s.done ? (
                    <CheckCircle2Icon aria-label="Selesai" className="size-5 shrink-0 text-green-700 dark:text-green-400" />
                  ) : (
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums">{i + 1}</span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={`text-sm font-medium ${s.done ? 'text-muted-foreground' : ''}`}>{s.label}</span>
                    <span className="text-xs text-muted-foreground">{s.note}</span>
                  </span>
                  <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}
