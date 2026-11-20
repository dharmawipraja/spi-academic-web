import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { api, ApiError, unwrap } from '@/lib/api/client'
import { formatSlot } from '@/lib/schedule'
import { AddStudentDialog } from './add-student-dialog'
import { LecturersEditor } from './lecturers-editor'
import { SlotsEditor } from './slots-editor'
import { StudentList } from './student-list'

type Dialog = { kind: 'cancel' } | { kind: 'add' } | { kind: 'remove'; enrollmentId: string; who: string }

export function OfferingPage({ id }: { id: string }) {
  const qc = useQueryClient()
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const { data, isLoading, error } = useQuery({
    queryKey: ['class-offerings', id],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/{id}', { params: { path: { id } } })),
    // A missing class gets its own page below; other errors still toast
    meta: { errorToast: (e: unknown) => !(e instanceof ApiError && e.status === 404) },
  })
  // Batalkan keeps the class (Buat kelas kuliah won't make it again) and takes it off every list; Pulihkan brings it back
  const setCancelled = useMutation({
    mutationFn: async (cancel: boolean) =>
      unwrap(cancel ? await api.POST('/api/class-offerings/{id}/cancel', { params: { path: { id } } }) : await api.POST('/api/class-offerings/{id}/restore', { params: { path: { id } } })),
    onSuccess: (_, cancel) => {
      toast.success(cancel ? 'Kelas kuliah dibatalkan' : 'Kelas kuliah dipulihkan')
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
  const locked = data.cancelled || data.termClosed
  const leftCount = data.students.filter((s) => s.left).length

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
            {data.course.sks} SKS · Kelas {data.cohort.name} · Semester ke-{data.semester}, {data.term.name}
          </p>
          <Link
            to="/manajemen/kelas-kuliah"
            search={{ termId: data.term.id, cohortId: data.cohort.id, view: 'kalender' }}
            className="text-sm underline-offset-4 hover:underline"
          >
            Lihat jadwal seminggu kelas {data.cohort.name}
          </Link>
        </div>
        {!data.termClosed &&
          (data.cancelled ? (
            <Button variant="outline" disabled={setCancelled.isPending} onClick={() => setCancelled.mutate(false)}>
              Pulihkan kelas kuliah
            </Button>
          ) : (
            <Button variant="destructive" onClick={() => setDialog({ kind: 'cancel' })}>
              Batalkan kelas kuliah
            </Button>
          ))}
      </div>

      {data.cancelled && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
          Kelas kuliah ini dibatalkan: tidak ada di daftar, jadwal, dan KRS, dan Buat kelas kuliah tidak membuatnya lagi.
          {!data.termClosed && ' Pulihkan bila dibatalkan karena keliru; mahasiswanya ikut kembali.'}
        </p>
      )}
      {data.termClosed && (
        <p className="rounded-md border bg-muted/50 p-3 text-sm">{data.term.name} sudah lewat, jadi kelas kuliah ini tidak bisa diubah lagi.</p>
      )}

      {locked ? (
        <section className="flex flex-col gap-1 text-sm">
          <h2 className="font-medium">Dosen dan jadwal</h2>
          <p>{data.lecturers.length ? data.lecturers.map((l) => l.name).join(', ') : 'Belum ada dosen'}</p>
          {data.slots.length ? data.slots.map((sl) => <p key={`${sl.day}${sl.startsAt}`}>{formatSlot(sl)}</p>) : <p>Belum ada jadwal</p>}
        </section>
      ) : (
        <>
          <LecturersEditor offeringId={id} initial={data.lecturers} />
          <SlotsEditor offering={data} />
        </>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">
            Mahasiswa ({data.studentCount})
            {leftCount > 0 && <span className="ml-2 text-sm font-normal text-muted-foreground">{leftCount} berhenti ikut di tengah semester</span>}
          </h2>
          {!locked && <Button onClick={() => setDialog({ kind: 'add' })}>Tambah mahasiswa</Button>}
        </div>
        <StudentList
          students={data.students}
          onRemove={locked ? undefined : (enrollmentId) => {
            const s = data.students.find((x) => x.enrollmentId === enrollmentId)!
            setDialog({ kind: 'remove', enrollmentId, who: `${s.name} (${s.nim})` })
          }}
        />
      </section>

      {dialog?.kind === 'cancel' && (
        <ConfirmDialog
          title={`Batalkan ${data.course.code} ${data.course.name} untuk kelas ${data.cohort.name}?`}
          description="Kelas kuliah ini hilang dari daftar, jadwal, dan KRS mahasiswanya, dan Buat kelas kuliah tidak membuatnya lagi. Anda bisa memulihkannya selama semesternya belum lewat."
          confirmLabel="Batalkan kelas kuliah"
          pending={setCancelled.isPending}
          onConfirm={() => setCancelled.mutate(true)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'remove' && (
        <ConfirmDialog
          title={`Keluarkan ${dialog.who}?`}
          description="Ia hilang dari kelas kuliah ini dan dari KRS-nya, dan Buat kelas kuliah tidak memasukkannya lagi. Tambahkan lagi lewat Tambah mahasiswa bila keliru."
          confirmLabel="Keluarkan"
          pending={removeStudent.isPending}
          onConfirm={() => removeStudent.mutate(dialog.enrollmentId)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'add' && <AddStudentDialog offeringId={id} enrolled={data.students.map((s) => s.studentProfileId)} onClose={() => setDialog(null)} />}
    </div>
  )
}
