import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { BackArrow } from '@/components/back-arrow'
import { UnsavedChangesGuard } from '@/components/unsaved-changes'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { UploadLaporanDialog } from '@/features/graduation/upload-laporan-dialog'
import { useWisudaActions } from '@/features/graduation/use-wisuda-actions'
import { useActionOutcome } from '@/hooks/use-action-outcome'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { EntryAction } from '@/lib/entry-actions'
import { GENDER_LABELS, LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { refreshStudentViews } from '@/lib/student-views'
import { levelsLabel, summaryLine } from '@/lib/student-record'
import { cn } from '@/lib/utils'
import { AlumniDialog } from './alumni-dialog'
import { CancelContinueDialog } from './cancel-continue-dialog'
import { ChangeHistory } from './change-history'
import { ClassList } from './class-list'
import { CourseNilaiCard } from './course-nilai-card'
import { ContinueProgramDialog } from './continue-program-dialog'
import { KelasHistory } from './kelas-history'
import { DataDiriCard } from './data-diri-card'
import { DocumentsCard } from './documents-card'
import { FixPanel } from './fix-panel'
import { FIX_ANCHORS } from '@/lib/fix-options'
import { type Open, MagangCard } from './magang-card'
import { PaymentCard } from './payment-card'
import { ProgramCard } from './program-card'
import { RecordSteps } from './record-steps'
import { StatusDialog } from './status-dialog'
import { TranskripCard } from './transkrip-card'
import { StatusHistory } from './status-history'
import { UndoLulusDialog } from './undo-lulus-dialog'
import type { CardProps } from './section-card'
import type { Student } from './student-table'
import { useCanChange } from '@/hooks/use-can-change'
import { TugasAkhirDialog } from '@/features/magang/tugas-akhir-dialog'

// The page's own dialogs; the magang dialogs are the Magang card's, the wisuda actions `useWisudaActions`
type Action = 'status' | 'upload' | 'upload_tugas_akhir' | 'undo_lulus' | 'continue' | 'cancel_continue' | 'alumni'
type Section = 'dataDiri' | 'program'

// One program entry: its steps, program, magang and classes on the left; the person's data and payment on the right
export function StudentPage({ id }: { id: string }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const canEdit = useCanChange()
  // The API answers a non-uuid id with a 422, not a 404, so the page checks it itself
  const valid = z.uuid().safeParse(id).success
  // Set once Urungkan lanjut program has removed this entry, so its queries don't run again before the page moves on
  const [leaving, setLeaving] = useState(false)
  const [action, setAction] = useState<Action | null>(null)
  const [magang, setMagang] = useState<Open | null>(null)
  const close = () => setAction(null)
  // One card open at a time, so no edit is lost to another; `dirty` once something in it was changed
  const [editing, setEditing] = useState<Section | null>(null)
  const [dirty, setDirty] = useState(false)
  const enabled = valid && !leaving
  const student = useQuery({
    queryKey: ['students', id],
    queryFn: async () => unwrap(await api.GET('/api/students/{id}', { params: { path: { id } } })),
    enabled,
  })
  const history = useQuery({
    queryKey: ['students', id, 'history'],
    queryFn: async () => unwrap(await api.GET('/api/students/{id}/history', { params: { path: { id } } })),
    enabled,
  })
  // The same wisuda actions as the Wisuda page's, on this entry's wisuda record
  const wisuda = useWisudaActions()
  // Status alumni for this one student: a toast naming them, or the refusal in the API's words
  const alumni = useActionOutcome()
  // Lanjut program and Urungkan lanjut program hand back the entry to open; replacing keeps Back off a removed one
  const openEntry = (entry: Student) => navigate({ to: '/manajemen/mahasiswa/$id', params: { id: entry.id }, search: true, replace: true })
  // Every action a step offers (`recordActions`); a new one fails the build until it opens something here
  const onAction = (a: EntryAction) => {
    switch (a) {
      case 'start':
      case 'finish':
      case 'move':
      case 'supervisor':
      case 'luluskan':
      case 'nilai':
      case 'upload_tugas_akhir':
      case 'undo_tugas_akhir':
        return setMagang(a)
      case 'tidak_ikut':
      case 'batal':
      case 'tandai_bayar':
      case 'hapus_tanda_bayar':
      case 'ikutkan_gelombang':
      case 'ikutkan_wisuda': {
        // Offered only with a wisuda record (`recordActions`)
        const d = student.data
        if (d?.graduation) wisuda.ask(a, [{ id: d.graduation.recordId, name: d.name }])
        return
      }
      case 'upload':
      case 'upload_tugas_akhir':
      case 'status':
      case 'continue':
      case 'cancel_continue':
      case 'undo_lulus':
      case 'alumni':
        return setAction(a)
      default:
        return a satisfies never
    }
  }

  if (!valid) return <NotFound />
  if (leaving) return <PageSkeleton />
  // A 404 wins over cached data: the entry may have been removed in another tab
  if ([student.error, history.error].some((e) => e instanceof ApiError && e.status === 404)) return <NotFound />
  const s = student.data
  const h = history.data
  if (!s || !h) {
    const error = student.error ?? history.error
    if (!error) return <PageSkeleton />
    return (
      <div role="alert" className="flex flex-col items-start gap-2 text-sm">
        <Link to="/manajemen/mahasiswa" search={true} activeOptions={{ exact: true }} className="inline-flex items-center gap-1 text-muted-foreground underline-offset-4 hover:underline">
          <BackArrow />
          Mahasiswa
        </Link>
        <p className="text-destructive">Data mahasiswa gagal dimuat.</p>
        <p className="text-muted-foreground">{error.message}</p>
        <Button
          variant="outline"
          disabled={student.isFetching || history.isFetching}
          onClick={() => {
            void student.refetch()
            void history.refetch()
          }}
        >
          Coba lagi
        </Button>
      </div>
    )
  }

  const several = h.programs.length > 1
  const levels = levelsLabel(h.programs.map((p) => p.level))
  const card = (key: Section): CardProps => ({
    student: s,
    editing: editing === key,
    locked: editing !== null && editing !== key,
    onEdit: () => setEditing(key),
    onDone: () => {
      setEditing(null)
      setDirty(false)
    },
    onDirty: setDirty,
  })
  return (
    <div className="flex flex-col gap-4">
      <UnsavedChangesGuard when={dirty} />
      <div>
        <Link to="/manajemen/mahasiswa" search={true} activeOptions={{ exact: true }} className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline">
          <BackArrow />
          Mahasiswa
        </Link>
        <h1 className="text-xl font-semibold">{s.name}</h1>
        <p className="text-sm text-muted-foreground">
          <span className="font-mono">{s.nim}</span> · {GENDER_LABELS[s.gender]}
          {several && ` · ${h.programs.length} program`}
        </p>
        {/* The student in one sentence, before the boxes that each tell part of it */}
        <p className="mt-2 text-sm">{summaryLine(s, h.magang, h.periods)}</p>
        {/* Pimpinan reads the page; the buttons that change it are gone, so say who changes it */}
        {!canEdit && <p className="mt-1 text-xs text-muted-foreground">Hanya lihat. Perubahan data dilakukan oleh Staf Akademik.</p>}
      </div>

      {/* In API order, which is program order (the chain's first entry first); shown even for one, so the program is always named */}
      <nav aria-label="Program" className="flex flex-wrap gap-1 border-b">
        {h.programs.map((p) => (
          <Link
            key={p.id}
            to="/manajemen/mahasiswa/$id"
            params={{ id: p.id }}
            search={true}
            aria-current={p.id === id ? 'page' : undefined}
            className={cn('-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm', p.id === id ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}
          >
            {LEVEL_LABELS[p.level]} {p.jurusan.code}
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONES[p.status]}`}>{STUDENT_STATUS_LABELS[p.status]}</span>
          </Link>
        ))}
      </nav>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <RecordSteps student={s} locked={editing !== null} onAction={onAction} />
          <div id={FIX_ANCHORS.riwayat_status} className="scroll-mt-4">
            <StatusHistory student={s} periods={h.periods} locked={editing !== null} />
          </div>
          <ProgramCard {...card('program')} />
          <KelasHistory kelas={h.kelas} several={several} />
          <div id={FIX_ANCHORS.magang} className="scroll-mt-4">
          <MagangCard student={s} history={h.magang} undo={h.magangUndo} periods={h.periods} locked={editing !== null} open={magang} onOpen={setMagang} onUpload={() => setAction('upload')} />
          </div>
          <CourseNilaiCard profileId={id} level={s.level} canEdit={canEdit && s.status !== 'lulus'} />
          <TranskripCard profileId={id} lulus={s.status === 'lulus'} />
          <ClassList classes={h.classes} level={s.level} missing={s.missingClasses} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <DataDiriCard {...card('dataDiri')} scope={several ? `Berlaku untuk ${levels}` : undefined} otherLevels={several ? levelsLabel(h.programs.filter((p) => p.id !== id).map((p) => p.level)) : undefined} />
          <PaymentCard student={s} scope={several ? `Satu akun untuk ${levels}` : undefined} canEdit={canEdit} />
          {/* Staf Akademik only, and only once this program is Lulus (the API refuses the rest too) */}
          {canEdit && s.status === 'lulus' && <DocumentsCard student={s} />}
          <FixPanel student={s} history={h} locked={editing !== null} onAction={onAction} onEdit={setEditing} />
          <ChangeHistory id={id} several={several} />
        </div>
      </div>

      {/* The upload dialog doesn't refresh the students itself */}
      {action === 'status' && <StatusDialog student={s} magangUndo={h.magangUndo} period={h.periods[0]} onDone={close} onClose={close} />}
      {action === 'upload' && <UploadLaporanDialog student={s} onClose={close} onUploaded={() => void refreshStudentViews(qc)} />}
      {action === 'upload_tugas_akhir' && <TugasAkhirDialog student={s} onClose={close} />}
      {action === 'undo_lulus' && <UndoLulusDialog student={s} onDone={close} onClose={close} />}
      {wisuda.dialogs}
      {action === 'continue' && <ContinueProgramDialog student={s} onDone={(next) => void openEntry(next)} onClose={close} />}
      {action === 'cancel_continue' && (
        <CancelContinueDialog
          student={s}
          // The dialog has already dropped this entry's queries
          onDone={(earlier) => {
            setLeaving(true)
            void openEntry(earlier)
          }}
          onClose={close}
        />
      )}
      {action === 'alumni' && (
        <AlumniDialog
          target={{ ids: [id] }}
          student={s}
          onDone={(r, words) => {
            close()
            alumni.report(r, words, { name: s.name })
          }}
          onClose={close}
        />
      )}
    </div>
  )
}

function NotFound() {
  return (
    <div className="flex flex-col items-start gap-2">
      <p>Data mahasiswa ini tidak ditemukan</p>
      <Link to="/manajemen/mahasiswa" search={true} activeOptions={{ exact: true }} className="inline-flex items-center gap-1 underline">
        <BackArrow />
        Kembali ke daftar mahasiswa
      </Link>
    </div>
  )
}

function PageSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status">
      <span className="sr-only">Memuat data mahasiswa…</span>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-7 w-64" />
      <Skeleton className="h-9 w-full" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </div>
  )
}
