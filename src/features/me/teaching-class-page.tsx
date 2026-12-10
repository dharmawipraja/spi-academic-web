import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { BackArrow } from '@/components/back-arrow'
import { NilaiSheet } from '@/features/offerings/nilai-sheet'
import { StudentList } from '@/features/offerings/student-list'
import { DosenMeetings } from './dosen-meetings'
import { api, ApiError, unwrap } from '@/lib/api/client'
import { formatSlot } from '@/lib/schedule'

export function TeachingClassPage({ id }: { id: string }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['class-offerings', id],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/{id}', { params: { path: { id } } })),
    // A missing class gets its own message below; other errors still toast
    meta: { errorToast: (e: unknown) => !(e instanceof ApiError && e.status === 404) },
  })
  if (error instanceof ApiError && error.status === 404) {
    return (
      <div className="flex flex-col gap-2">
        <p>Kelas kuliah tidak ditemukan</p>
        <Link to="/dosen/kelas" className="inline-flex items-center gap-1 underline">
          <BackArrow />
          Kembali ke Kelas kuliah saya
        </Link>
      </div>
    )
  }
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat kelas kuliah.</p>
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link to="/dosen/kelas" className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline">
          <BackArrow />
          Kelas kuliah saya
        </Link>
        <h1 className="text-xl font-semibold wrap-break-word">
          {data.course.code} {data.course.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          {data.course.sks} SKS · Kelas {data.cohort.name} · Semester {data.semester}, {data.term.name}
        </p>
        {data.slots.map((s, i) => (
          <p key={i} className="text-sm">
            {formatSlot(s)}
          </p>
        ))}
      </div>
      <DosenMeetings offeringId={data.id} />
      <NilaiSheet offeringId={data.id} />
      <section className="flex flex-col gap-2">
        <h2 className="font-medium">Mahasiswa ({data.studentCount})</h2>
        <StudentList students={data.students} kelas={data.cohort.name} />
      </section>
    </div>
  )
}
