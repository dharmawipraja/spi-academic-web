import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { BackArrow } from '@/components/back-arrow'
import { restoredMessage } from '@/features/offerings/restored-message'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { useCanChange } from '@/hooks/use-can-change'
import { useExcelDownload } from '@/hooks/use-excel-download'
import { api, ApiError, unwrap } from '@/lib/api/client'
import { lulusRow, rowMark } from '@/lib/nilai'
import { formatSlot } from '@/lib/schedule'
import { AddStudentDialog } from './add-student-dialog'
import { LecturersEditor } from './lecturers-editor'
import { MeetingsList } from './meetings-list'
import { AttendanceSummary } from './attendance-summary'
import { NilaiSheet } from './nilai-sheet'
import { SlotsEditor } from './slots-editor'
import { StudentList } from './student-list'

type Dialog = { kind: 'cancel' } | { kind: 'add' } | { kind: 'remove'; enrollmentId: string; who: string }

export function OfferingPage({ id }: { id: string }) {
  const qc = useQueryClient()
  const canChange = useCanChange()
  const [dialog, setDialog] = useState<Dialog | null>(null)

  const { data, isLoading, error } = useQuery({
    queryKey: ['class-offerings', id],
    queryFn: async () => unwrap(await api.GET('/api/class-offerings/{id}', { params: { path: { id } } })),
    // A missing class gets its own page below; other errors still toast
    meta: { errorToast: (e: unknown) => !(e instanceof ApiError && e.status === 404) },
  })
  // Batalkan keeps the class (Buat mata kuliah won't make it again) and takes it off every list; Pulihkan brings it back
  const setCancelled = useMutation({
    mutationFn: async (cancel: boolean) =>
      unwrap(cancel ? await api.POST('/api/class-offerings/{id}/cancel', { params: { path: { id } } }) : await api.POST('/api/class-offerings/{id}/restore', { params: { path: { id } } })),
    onSuccess: (r, cancel) => {
      toast.success(cancel ? 'Kelas kuliah dibatalkan' : restoredMessage(r))
      qc.invalidateQueries({ queryKey: ['class-offerings'] })
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => setDialog(null),
  })
  const download = useExcelDownload('kelas-kuliah.xlsx', () => api.GET('/api/class-offerings/{id}/export', { params: { path: { id } }, parseAs: 'blob' }))
  const removeStudent = useMutation({
    mutationFn: async (enrollmentId: string) =>
      unwrap(await api.DELETE('/api/class-offerings/{id}/enrollments/{enrollmentId}', { params: { path: { id, enrollmentId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['class-offerings'] }),
    onError: (e) => toast.error(e.message),
    onSettled: () => setDialog(null),
  })

  // The sections only exist once the class has loaded, so the router's own hash scroll misses them on a cold load
  const hash = useLocation({ select: (l) => l.hash })
  const scrolled = useRef('')
  useEffect(() => {
    // Once per class and hash, so a refetch after a save does not jump back
    const key = `${id}#${hash}`
    if (!data || !hash || scrolled.current === key) return
    scrolled.current = key
    document.getElementById(hash)?.scrollIntoView()
  }, [data, hash, id])

  if (error instanceof ApiError && error.status === 404) {
    return (
      <div className="flex flex-col gap-2">
        <p>Kelas kuliah tidak ditemukan</p>
        <Link to="/manajemen/jadwal" className="inline-flex items-center gap-1 underline">
          <BackArrow />
          Kembali ke Jadwal
        </Link>
      </div>
    )
  }
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat kelas kuliah.</p>
  // Pimpinan reads the page as a closed semester's: dosen and jadwal as text, no add, remove or edit
  const locked = data.cancelled || data.termClosed || !canChange
  const leftCount = data.students.filter((s) => rowMark(s, '')?.left).length
  // A Lulus counted one of the rows: Batalkan would change a graduate's transkrip, and the API refuses it (NILAI_TERKUNCI)
  const lulusHere = data.students.filter(lulusRow).map((s) => s.name)
  // The API's studentCount already counts a continuedAs row as the student's seat
  const studentCount = data.studentCount

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link to="/manajemen/jadwal" className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline">
            <BackArrow />
            Jadwal
          </Link>
          <h1 className="text-xl font-semibold">
            {data.course.code} {data.course.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {data.course.sks} SKS · Kelas {data.cohort.name} · Semester ke-{data.semester}, {data.term.name}
          </p>
          <Link
            to="/manajemen/jadwal"
            search={{ termId: data.term.id, cohortId: data.cohort.id }}
            className="text-sm underline-offset-4 hover:underline"
          >
            Lihat jadwal seminggu kelas {data.cohort.name}
          </Link>
        </div>
        {canChange && (
          <div className="flex flex-wrap gap-2">
            {/* Rekap absensi and nilai, one row per student; open also once the semester is closed */}
            <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>
              Unduh Excel
            </Button>
            {!data.termClosed &&
              (data.cancelled ? (
                <Button variant="outline" disabled={setCancelled.isPending} onClick={() => setCancelled.mutate(false)}>
                  Pulihkan kelas kuliah
                </Button>
              ) : (
                <div className="flex flex-col items-end gap-1">
                  <Button variant="destructive" disabled={lulusHere.length > 0} aria-describedby={lulusHere.length ? 'batalkan-lulus' : undefined} onClick={() => setDialog({ kind: 'cancel' })}>
                    Batalkan kelas kuliah ini
                  </Button>
                  {lulusHere.length > 0 && (
                    <p id="batalkan-lulus" className="max-w-xs text-right text-xs text-muted-foreground">
                      Tidak bisa dibatalkan: {lulusHere.join(', ')} sudah Lulus dengan nilai kelas kuliah ini.
                    </p>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Staff missed absensi and nilai at the bottom of this long page; these jump straight to each section */}
      <nav aria-label="Bagian halaman" className="-mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {(locked
          ? [['dosen', 'Dosen dan jadwal'], ['pertemuan', 'Pertemuan & absensi'], ['nilai', 'Nilai'], ['mahasiswa', 'Mahasiswa']]
          : [['dosen', 'Dosen'], ['jadwal', 'Jadwal'], ['pertemuan', 'Pertemuan & absensi'], ['nilai', 'Nilai'], ['mahasiswa', 'Mahasiswa']]
        ).map(([hash, label]) => (
          <Link key={hash} to="/manajemen/jadwal/$id" params={{ id }} hash={hash} className="underline underline-offset-4">
            {label}
          </Link>
        ))}
      </nav>

      {data.cancelled && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
          Kelas kuliah ini dibatalkan: tidak ada di daftar dan jadwal, dan Buat kelas kuliah tidak membuatnya lagi.
          {canChange && !data.termClosed && ' Pulihkan bila dibatalkan karena keliru; mahasiswanya ikut kembali.'}
        </p>
      )}
      {data.termClosed && (
        <p className="rounded-md border bg-muted/50 p-3 text-sm">
          {canChange
            ? `${data.term.name} sudah lewat: dosen, jadwal, pertemuan dan mahasiswanya tidak bisa diubah lagi. Nilai masih bisa diperbaiki oleh Staf Akademik.`
            : `${data.term.name} sudah lewat, jadi kelas kuliah ini tidak bisa diubah lagi.`}
        </p>
      )}
      {!canChange && <p className="-mt-3 text-xs text-muted-foreground">Hanya lihat. Perubahan dilakukan oleh Staf Akademik dan dosen kelas kuliah ini.</p>}

      {locked ? (
        <section id="dosen" className="flex flex-col gap-1 text-sm">
          <h2 className="font-medium">Dosen dan jadwal</h2>
          <p>{data.lecturers.length ? data.lecturers.map((l) => l.name).join(', ') : 'Belum ada dosen'}</p>
          {data.slots.length ? data.slots.map((sl) => <p key={`${sl.day}${sl.startsAt}`}>{formatSlot(sl)}</p>) : <p>Belum ada jadwal</p>}
        </section>
      ) : (
        <>
          <div id="dosen">
            <LecturersEditor offeringId={id} termId={data.term.id} courseId={data.course.id} initial={data.lecturers} />
          </div>
          <div id="jadwal">
            {/* Keyed on the class, not its jadwal: a refetch would wipe a draft. The editor takes a new jadwal itself when it has none */}
            <SlotsEditor key={data.id} offering={data} />
          </div>
        </>
      )}

      <MeetingsList offering={data} locked={locked} />
      <AttendanceSummary offeringId={id} />
      <NilaiSheet offeringId={id} reader={!canChange} />

      <section id="mahasiswa" className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">
            Mahasiswa ({studentCount})
            {leftCount > 0 && <span className="ml-2 text-sm font-normal text-muted-foreground">{leftCount} berhenti ikut di tengah semester</span>}
          </h2>
          {!locked && <Button onClick={() => setDialog({ kind: 'add' })}>Tambah mahasiswa</Button>}
        </div>
        <StudentList
          students={data.students}
          kelas={data.cohort.name}
          onRemove={locked ? undefined : (enrollmentId) => {
            const s = data.students.find((x) => x.enrollmentId === enrollmentId)!
            setDialog({ kind: 'remove', enrollmentId, who: `${s.name} (${s.nim})` })
          }}
        />
      </section>

      {dialog?.kind === 'cancel' && (
        <ConfirmDialog
          title={`Batalkan ${data.course.code} ${data.course.name} untuk kelas ${data.cohort.name}?`}
          description="Kelas kuliah ini hilang dari daftar dan jadwal, dan Buat kelas kuliah tidak membuatnya lagi. Anda bisa memulihkannya selama semesternya belum lewat."
          confirmLabel="Batalkan kelas kuliah ini"
          pending={setCancelled.isPending}
          onConfirm={() => setCancelled.mutate(true)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'remove' && (
        <ConfirmDialog
          title={`Keluarkan ${dialog.who}?`}
          description="Ia hilang dari daftar mahasiswa kelas kuliah ini, dan Buat kelas kuliah tidak memasukkannya lagi. Tambahkan lagi lewat Tambah mahasiswa bila keliru."
          confirmLabel="Keluarkan"
          pending={removeStudent.isPending}
          onConfirm={() => removeStudent.mutate(dialog.enrollmentId)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'add' && <AddStudentDialog offeringId={id} onClose={() => setDialog(null)} />}
    </div>
  )
}
