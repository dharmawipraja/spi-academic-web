import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { api, ApiError, unwrap } from '@/lib/api/client'
import { AddStudentDialog } from './add-student-dialog'
import { LecturersEditor } from './lecturers-editor'
import { SlotsEditor } from './slots-editor'
import { StudentList } from './student-list'

type Dialog = { kind: 'delete' } | { kind: 'add' } | { kind: 'remove'; enrollmentId: string }

export function OfferingPage({ id }: { id: string }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const { data, isLoading, error } = useQuery({
    queryKey: ['class-offerings', id],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/{id}', { params: { path: { id } } })),
  })
  const removeOffering = useMutation({
    mutationFn: async () => unwrap(await api.DELETE('/api/class-offerings/{id}', { params: { path: { id } } })),
    onSuccess: async () => {
      await navigate({ to: '/manajemen/kelas-kuliah' })
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => setDialog(null),
  })
  const removeStudent = useMutation({
    mutationFn: async (enrollmentId: string) =>
      unwrap(await api.DELETE('/api/class-offerings/{id}/enrollments/{enrollmentId}', { params: { path: { id, enrollmentId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['class-offerings'] }),
    onError: (e) => toast.error(e.message),
    onSettled: () => setDialog(null),
  })

  if (error instanceof ApiError && error.status === 404) {
    return (
      <div className="flex flex-col gap-2">
        <p>Kelas kuliah tidak ditemukan</p>
        <Link to="/manajemen/kelas-kuliah" className="underline">
          Kembali ke daftar kelas kuliah
        </Link>
      </div>
    )
  }
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat kelas kuliah.</p>

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link to="/manajemen/kelas-kuliah" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
            Kelas Kuliah
          </Link>
          <h1 className="text-xl font-semibold">
            {data.course.code} {data.course.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {data.course.sks} SKS · Kelas {data.cohort.name} · Semester {data.semester}, {data.term.name}
          </p>
        </div>
        <Button variant="destructive" onClick={() => setDialog({ kind: 'delete' })}>
          Hapus kelas kuliah
        </Button>
      </div>

      <LecturersEditor offeringId={id} initial={data.lecturers} />
      <SlotsEditor offeringId={id} initial={data.slots} />

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Mahasiswa ({data.studentCount})</h2>
          <Button onClick={() => setDialog({ kind: 'add' })}>Tambah mahasiswa</Button>
        </div>
        <StudentList students={data.students} onRemove={(enrollmentId) => setDialog({ kind: 'remove', enrollmentId })} />
      </section>

      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title="Hapus kelas kuliah"
          description="Semua mahasiswa di kelas kuliah ini ikut dihapus dari KRS-nya"
          confirmLabel="Hapus"
          pending={removeOffering.isPending}
          onConfirm={() => removeOffering.mutate()}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'remove' && (
        <ConfirmDialog
          title="Hapus mahasiswa"
          description="Mahasiswa ini dihapus dari kelas kuliah dan KRS-nya."
          confirmLabel="Hapus"
          pending={removeStudent.isPending}
          onConfirm={() => removeStudent.mutate(dialog.enrollmentId)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'add' && <AddStudentDialog offeringId={id} onClose={() => setDialog(null)} />}
    </div>
  )
}
