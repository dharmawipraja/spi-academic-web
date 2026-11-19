import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { UnsavedChangesGuard } from '@/components/unsaved-changes'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ReasonDialog } from '@/features/graduation/reason-dialog'
import { UploadLaporanDialog } from '@/features/graduation/upload-laporan-dialog'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { EntryAction, WisudaAction } from '@/lib/entry-actions'
import { GENDER_LABELS, LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { refreshStudentViews } from '@/lib/student-views'
import { undoToast } from '@/lib/undo-toast'
import { WISUDA_DONE, levelsLabel } from '@/lib/student-record'
import { cn } from '@/lib/utils'
import { AlumniDialog } from './alumni-dialog'
import { CancelContinueDialog } from './cancel-continue-dialog'
import { ClassList } from './class-list'
import { ContinueProgramDialog } from './continue-program-dialog'
import { DataDiriCard } from './data-diri-card'
import { type Open, MagangCard } from './magang-card'
import { PaymentCard } from './payment-card'
import { ProgramCard } from './program-card'
import { RecordSteps } from './record-steps'
import { StatusDialog } from './status-dialog'
import { StatusHistory } from './status-history'
import { UndoLulusDialog } from './undo-lulus-dialog'
import type { CardProps } from './section-card'
import type { Student } from './student-table'

// The page's own dialogs; the magang dialogs are the Magang card's, the wisuda actions the mutation below
type Action = 'status' | 'upload' | 'undo_lulus' | 'continue' | 'cancel_continue' | 'alumni'
type Section = 'dataDiri' | 'program'

// Tidak ikut and Batal wisuda keep a reason
const NEEDS_REASON = { tidak_ikut: 'Tidak ikut', batal: 'Batal wisuda' } as const

// One program entry: its steps, program, magang and classes on the left; the person's data and payment on the right
export function StudentPage({ id }: { id: string }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  // The API answers a non-uuid id with a 422, not a 404, so the page checks it itself
  const valid = z.uuid().safeParse(id).success
  // Set once Urungkan lanjut program has removed this entry, so its queries don't run again before the page moves on
  const [leaving, setLeaving] = useState(false)
  const [action, setAction] = useState<Action | null>(null)
  const [magang, setMagang] = useState<Open | null>(null)
  const [asking, setAsking] = useState<keyof typeof NEEDS_REASON | null>(null)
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
  // The wisuda actions take the wisuda record's id; a refusal is shown as the API words it, and a success carries its Urungkan
  const wisuda = useMutation({
    mutationFn: async ({ action, reason }: { action: WisudaAction; reason?: string }) => {
      const recordId = student.data?.graduation?.recordId
      if (!recordId) throw new Error('Data wisuda mahasiswa ini belum dimuat. Muat ulang halaman, lalu coba lagi.')
      const body = action === 'tidak_ikut' || action === 'batal' ? { action, ids: [recordId], reason: reason ?? '' } : { action, ids: [recordId] }
      return unwrap(await api.POST('/api/graduation-candidates/actions', { body }))
    },
    onSuccess: (r, { action }) => {
      setAsking(null)
      // Returned, so the mutation stays pending until the record has refetched: Tandai bayar turns into Hapus tanda bayar
      // in the same spot, and a late second click of a double click must not land on it
      const refreshed = refreshStudentViews(qc)
      const skip = r.skipped[0]
      if (skip) toast.error(skip.message)
      else
        undoToast(WISUDA_DONE[action](student.data?.name ?? 'Mahasiswa'), async () => {
          const undone = unwrap(await api.POST('/api/graduation-candidates/undo', { body: { auditIds: r.undo } }))
          void refreshStudentViews(qc)
          if (undone.skipped[0]) throw new Error(undone.skipped[0].message)
        })
      return refreshed
    },
    onError: (e) => {
      setAsking(null)
      toast.error(e.message)
    },
  })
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
        return setMagang(a)
      case 'tidak_ikut':
      case 'batal':
        return setAsking(a)
      case 'tandai_bayar':
      case 'hapus_tanda_bayar':
      case 'ikutkan_gelombang':
      case 'ikutkan_wisuda':
        if (!wisuda.isPending) wisuda.mutate({ action: a })
        return
      case 'upload':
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
        <Link to="/manajemen/mahasiswa" search={true} activeOptions={{ exact: true }} className="text-muted-foreground underline-offset-4 hover:underline">
          ← Mahasiswa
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
        <Link to="/manajemen/mahasiswa" search={true} activeOptions={{ exact: true }} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          ← Mahasiswa
        </Link>
        <h1 className="text-xl font-semibold">{s.name}</h1>
        <p className="text-sm text-muted-foreground">
          <span className="font-mono">{s.nim}</span> · {GENDER_LABELS[s.gender]}
          {several && ` · ${h.programs.length} program`}
        </p>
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
          <StatusHistory student={s} periods={h.periods} locked={editing !== null} />
          <ProgramCard {...card('program')} />
          <MagangCard student={s} history={h.magang} undo={h.magangUndo} periods={h.periods} locked={editing !== null} open={magang} onOpen={setMagang} onUpload={() => setAction('upload')} />
          <ClassList classes={h.classes} level={s.level} student={s} locked={editing !== null} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <DataDiriCard {...card('dataDiri')} scope={several ? `Berlaku untuk ${levels}` : undefined} otherLevels={several ? levelsLabel(h.programs.filter((p) => p.id !== id).map((p) => p.level)) : undefined} />
          <PaymentCard student={s} scope={several ? `Satu akun untuk ${levels}` : undefined} />
        </div>
      </div>

      {/* The upload dialog doesn't refresh the students itself */}
      {action === 'status' && <StatusDialog student={s} magangUndo={h.magangUndo} period={h.periods[0]} onDone={close} onClose={close} />}
      {action === 'upload' && <UploadLaporanDialog student={s} onClose={close} onUploaded={() => void refreshStudentViews(qc)} />}
      {action === 'undo_lulus' && <UndoLulusDialog student={s} onDone={close} onClose={close} />}
      {asking && (
        <ReasonDialog
          title={NEEDS_REASON[asking]}
          description={asking === 'batal' ? `${s.name} tidak akan ikut wisuda. Bila hanya salah unggah laporan, pakai Urungkan unggah laporan.` : `${s.name} tidak ikut gelombang ini dan menunggu gelombang berikutnya. Alasannya tersimpan di catatan.`}
          confirmLabel={NEEDS_REASON[asking]}
          pending={wisuda.isPending}
          onSubmit={(reason) => wisuda.mutate({ action: asking, reason })}
          onClose={() => setAsking(null)}
        />
      )}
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
      {action === 'alumni' && <AlumniDialog target={{ ids: [id] }} student={s} onDone={close} onClose={close} />}
    </div>
  )
}

function NotFound() {
  return (
    <div className="flex flex-col items-start gap-2">
      <p>Data mahasiswa ini tidak ditemukan</p>
      <Link to="/manajemen/mahasiswa" search={true} activeOptions={{ exact: true }} className="underline">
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
