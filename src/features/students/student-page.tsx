import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Fragment, type ReactNode, useId, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { type DetailSection, Empty } from '@/components/detail-sections'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { UploadLaporanDialog } from '@/features/graduation/upload-laporan-dialog'
import { ApiError, api, unwrap } from '@/lib/api/client'
import { formatRupiah, formatWita } from '@/lib/format'
import { GENDER_LABELS, LEVEL_LABELS, STATUS_TONES, STUDENT_STATUS_LABELS } from '@/lib/labels'
import { originLabel } from '@/lib/origin'
import { levelsLabel } from '@/lib/student-record'
import { cn } from '@/lib/utils'
import { AlumniDialog } from './alumni-dialog'
import { CancelContinueDialog } from './cancel-continue-dialog'
import { CancelLulusDialog } from './cancel-lulus-dialog'
import { ClassList } from './class-list'
import { ContinueProgramDialog } from './continue-program-dialog'
import { RecordSteps } from './record-steps'
import { SisaBayar } from './sisa-bayar'
import type { Student } from './student-table'

type Action = 'upload' | 'cancelLulus' | 'continue' | 'cancelContinue' | 'restore' | 'alumni'

// One program entry: its steps, program, magang and classes on the left; the person's data and payment on the right
export function StudentPage({ id }: { id: string }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  // The API answers a non-uuid id with a 422, not a 404, so the page checks it itself
  const valid = z.uuid().safeParse(id).success
  // Set once Batalkan lanjut program has removed this entry, so its queries don't run again before the page moves on
  const [leaving, setLeaving] = useState(false)
  const [action, setAction] = useState<Action | null>(null)
  const close = () => setAction(null)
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
  const restoreWisuda = useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/graduation-candidates/cancel-removal', { body: { studentProfileId: id } })),
    onSuccess: () => {
      toast.success('Keluar wisuda dibatalkan: mahasiswa kembali Bisa wisuda')
      qc.invalidateQueries({ queryKey: ['students'] })
      close()
    },
    onError: (e) => {
      toast.error(e.message)
      close()
    },
  })
  // Lanjut program and Batalkan lanjut program hand back the entry to open; replacing keeps Back off a removed one
  const openEntry = (entry: Student) => navigate({ to: '/manajemen/mahasiswa/$id', params: { id: entry.id }, search: true, replace: true })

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
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link to="/manajemen/mahasiswa" search={true} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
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
          <RecordSteps
            student={s}
            locked={false}
            actions={{
              onUpload: () => setAction('upload'),
              onCancelLulus: () => setAction('cancelLulus'),
              onContinue: () => setAction('continue'),
              onCancelContinue: () => setAction('cancelContinue'),
              onRestoreWisuda: () => setAction('restore'),
              onAlumni: () => setAction('alumni'),
            }}
          />
          <InfoCard
            title="Program"
            rows={[
              { label: 'Jurusan', value: `${s.jurusan.code} - ${s.jurusan.name}` },
              { label: 'Program', value: LEVEL_LABELS[s.level] },
              { label: 'Tahun masuk', value: s.intakeYear },
              { label: 'Angkatan', value: s.angkatan },
              { label: 'Kelas', value: s.cohort?.name ?? <Empty /> },
              { label: 'Asal', value: originLabel(s.origin) },
            ]}
          />
          <InfoCard
            title="Magang"
            rows={[
              { label: 'Tempat OJT', value: s.ojtPartner?.name ?? <Empty /> },
              { label: 'Dosen pembimbing', value: s.supervisor?.name ?? <Empty /> },
            ]}
          />
          <ClassList classes={h.classes} level={s.level} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <InfoCard
            title="Data diri"
            tag={several ? `Berlaku untuk ${levels}` : undefined}
            rows={[
              { label: 'Nama lengkap', value: s.name },
              { label: 'NIM', value: <span className="font-mono">{s.nim}</span> },
              { label: 'NIK', value: s.nik ? <span className="font-mono">{s.nik}</span> : <Empty /> },
              { label: 'Gender', value: GENDER_LABELS[s.gender] },
              { label: 'No HP', value: s.phone ?? <Empty /> },
              { label: 'Email', value: s.email ?? <Empty /> },
            ]}
          />
          <InfoCard
            title="Pembayaran"
            tag={several ? `Satu akun untuk ${levels}` : undefined}
            rows={[
              { label: 'Total bayar', value: s.totalFee === null ? <span className="text-muted-foreground">Belum diisi</span> : <span className="tabular-nums">{formatRupiah(s.totalFee)}</span> },
              { label: 'Sudah dibayar', value: s.paidAmount === null ? <Empty /> : <span className="tabular-nums">{formatRupiah(s.paidAmount)}</span> },
              { label: 'Sisa bayar', value: s.totalFee === null ? <Empty /> : <SisaBayar student={s} /> },
            ]}
          >
            {s.balanceUpdatedAt && (
              <p className="text-xs text-muted-foreground">
                Diubah {formatWita(s.balanceUpdatedAt)}
                {s.balanceUpdatedBy && ` oleh ${s.balanceUpdatedBy.name}`}
              </p>
            )}
          </InfoCard>
        </div>
      </div>

      {/* The upload dialog doesn't refresh the students itself */}
      {action === 'upload' && <UploadLaporanDialog student={s} onClose={close} onUploaded={() => void qc.invalidateQueries({ queryKey: ['students'] })} />}
      {action === 'cancelLulus' && <CancelLulusDialog student={s} onDone={close} onClose={close} />}
      {action === 'continue' && <ContinueProgramDialog student={s} onDone={(next) => void openEntry(next)} onClose={close} />}
      {action === 'cancelContinue' && (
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
      {action === 'restore' && (
        <ConfirmDialog
          title="Batalkan keluar wisuda?"
          description={`${s.name} kembali berstatus Bisa wisuda: masuk gelombang yang terbuka, atau menunggu gelombang berikutnya. Tanda bayar biaya wisudanya tetap.`}
          confirmLabel="Batalkan keluar wisuda"
          pending={restoreWisuda.isPending}
          onConfirm={() => restoreWisuda.mutate()}
          onClose={close}
        />
      )}
      {action === 'alumni' && <AlumniDialog target={{ ids: [id] }} student={s} onDone={close} onClose={close} />}
    </div>
  )
}

// A titled box of label and value rows, read-only
function InfoCard({ title, tag, rows, children }: { title: string; tag?: string; rows: DetailSection['rows']; children?: ReactNode }) {
  const heading = useId()
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4" aria-labelledby={heading}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={heading} className="font-medium">
          {title}
        </h2>
        {tag && <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{tag}</span>}
      </div>
      <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        {rows.map(({ label, value }) => (
          <Fragment key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </Fragment>
        ))}
      </dl>
      {children}
    </section>
  )
}

function NotFound() {
  return (
    <div className="flex flex-col items-start gap-2">
      <p>Data mahasiswa ini tidak ditemukan</p>
      <Link to="/manajemen/mahasiswa" className="underline">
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
