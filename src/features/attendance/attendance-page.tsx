import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { BackArrow } from '@/components/back-arrow'
import { UnsavedChangesGuard } from '@/components/unsaved-changes'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { api, ApiError, unwrap } from '@/lib/api/client'
import { ATTENDANCE_LABELS, NOTE_LABELS, STATUSES, attendanceBody, countStatuses, fillAllHadir, isRequired, missingNotes } from '@/lib/attendance'
import type { AttendanceView, Draft, Note } from '@/lib/attendance'
import { formatHariTanggal } from '@/lib/meetings'
import { jamRange } from '@/lib/schedule'

// Dark enough for white text (4.5:1) on a phone in daylight
const TONE = { hadir: 'bg-emerald-700 text-white', izin: 'bg-sky-700 text-white', sakit: 'bg-amber-700 text-white', alpa: 'bg-red-700 text-white' } as const

type Back = { to: '/dosen/kelas'; label: string } | { to: '/manajemen/jadwal/$id'; label: string }

const draftOf = (v: AttendanceView): Draft => Object.fromEntries(v.students.map((s) => [s.studentProfileId, s.status]))

/**
 * Absensi of one meeting: four status buttons per student, Semua hadir, Materi Pokok and Metode Pembelajaran (both
 * required) and Catatan (optional; owner, 2026-12-26), Simpan. The same screen for a dosen (their meetings) and Staf
 * Akademik (any); read-only with the reason when it can't be filled now. Fits a phone.
 */
export function AttendancePage({ meetingId, back }: { meetingId: string; back: Back }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['class-offerings', 'attendance', meetingId],
    queryFn: async () => unwrap(await api.GET('/api/class-meetings/{id}/attendance', { params: { path: { id: meetingId } } })),
    // A refetch would restart the form and drop unsaved statuses (a dosen switching apps or losing signal on a phone); reload to see others' changes
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  if (error instanceof ApiError && error.status === 404) return <p>Pertemuan tidak ditemukan.</p>
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  if (!data) return <p className="text-sm text-destructive">Gagal memuat absensi.</p>
  // Keyed by the saved list, so a save (or another person's, on reload) starts the draft afresh
  return <AttendanceForm key={JSON.stringify([data.meeting.materi, data.meeting.metode, data.meeting.catatan, data.students])} view={data} back={back} />
}

function AttendanceForm({ view, back }: { view: AttendanceView; back: Back }) {
  const qc = useQueryClient()
  const m = view.meeting
  const saved = draftOf(view)
  const [draft, setDraft] = useState<Draft>(saved)
  const [notes, setNotes] = useState({ materi: m.materi ?? '', metode: m.metode ?? '', catatan: m.catatan ?? '' })
  const body = attendanceBody({ materi: m.materi, metode: m.metode, catatan: m.catatan, draft: saved }, { ...notes, draft })
  const dirty = body !== null
  // Said only once Simpan is pressed, then kept up to date while typing
  const [tried, setTried] = useState(false)
  const missing = missingNotes(notes, draft)
  const rows = view.students.map((s) => ({ ...s, status: draft[s.studentProfileId] ?? null }))
  const counts = countStatuses(rows)

  const save = useMutation({
    mutationFn: async (sent: NonNullable<typeof body>) => unwrap(await api.PUT('/api/class-meetings/{id}/attendance', { params: { path: { id: m.id } }, body: sent })),
    onSuccess: (next) => {
      qc.setQueryData(['class-offerings', 'attendance', m.id], next)
      // Everything else under class-offerings, not this meeting: the answer is fresh, and a refetch landing later would
      // start the form afresh over statuses typed since
      qc.invalidateQueries({ queryKey: ['class-offerings'], predicate: (q) => !(q.queryKey[1] === 'attendance' && q.queryKey[2] === m.id) })
      toast.success('Absensi disimpan')
    },
    onError: (e) => toast.error(e.message),
  })
  const set = (id: string, status: Draft[string]) => setDraft({ ...draft, [id]: status })
  const submit = () => {
    if (!body) return
    setTried(true)
    // Simpan sticks to the bottom of a long list and the two fields are above it: the focus brings the empty one into view
    if (missing[0]) document.getElementById(missing[0])?.focus()
    else save.mutate(body)
  }
  const noteField = (n: Note) => ({
    id: n,
    value: notes[n],
    disabled: !view.editable || save.isPending,
    'aria-required': isRequired(n),
    'aria-invalid': tried && missing.includes(n),
    onChange: (e: { target: { value: string } }) => setNotes({ ...notes, [n]: e.target.value }),
  })
  const noteLabel = (n: Note) => (
    <FieldLabel htmlFor={n}>
      {NOTE_LABELS[n]}
      {view.editable && (isRequired(n) ? <span aria-hidden className="text-destructive"> *</span> : ' (opsional)')}
    </FieldLabel>
  )
  const noteError = (n: Note) => tried && missing.includes(n) && <FieldError>{NOTE_LABELS[n]} wajib diisi</FieldError>

  return (
    <div className="flex flex-col gap-4">
      <UnsavedChangesGuard when={dirty} saving={save.isPending} />
      <div>
        {back.to === '/dosen/kelas' ? (
          <Link to="/dosen/kelas" className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline">
            <BackArrow />
            {back.label}
          </Link>
        ) : (
          <Link to="/manajemen/jadwal/$id" params={{ id: m.offering.id }} className="inline-flex items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline">
            <BackArrow />
            {back.label}
          </Link>
        )}
        <h1 className="text-xl font-semibold wrap-break-word">
          Absensi {m.number ? `pertemuan ${m.number}` : 'pertemuan'} · {formatHariTanggal(m.date)}
        </h1>
        <p className="text-sm text-muted-foreground wrap-break-word">
          {m.offering.course.code} {m.offering.course.name} · {m.offering.cohort.name} · {jamRange(m.startsAt, m.endsAt)}
          {m.room ? ` · ${m.room.name}` : ''}
        </p>
      </div>
      {view.readOnlyReason && <p className="rounded-md border bg-muted/50 p-3 text-sm">{view.readOnlyReason}</p>}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <span role="status" className="flex flex-wrap gap-x-3">
          <span>Hadir {counts.hadir}</span>
          <span>Izin {counts.izin}</span>
          <span>Sakit {counts.sakit}</span>
          <span>Alpa {counts.alpa}</span>
          <span className="text-muted-foreground">Belum diisi {counts.empty}</span>
        </span>
        {view.editable && counts.empty > 0 && (
          <Button variant="outline" size="sm" className="ml-auto" disabled={save.isPending} onClick={() => setDraft(fillAllHadir(draft, view.students))}>
            Semua hadir
          </Button>
        )}
      </div>

      <Field data-invalid={tried && missing.includes('materi')}>
        {noteLabel('materi')}
        <Textarea {...noteField('materi')} maxLength={1000} placeholder="Apa yang diajarkan di pertemuan ini" />
        {noteError('materi')}
      </Field>
      <Field data-invalid={tried && missing.includes('metode')}>
        {noteLabel('metode')}
        <Input {...noteField('metode')} maxLength={200} placeholder="Misalnya ceramah, diskusi, demonstrasi, praktik" />
        {noteError('metode')}
      </Field>
      <Field>
        {noteLabel('catatan')}
        <Textarea {...noteField('catatan')} maxLength={1000} placeholder="Hal lain tentang pertemuan ini; tidak dilihat mahasiswa" />
      </Field>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Tidak ada mahasiswa di pertemuan ini.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {rows.map((s) => (
            <li key={s.studentProfileId} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-medium wrap-break-word">{s.name}</p>
                <p className="font-mono text-xs text-muted-foreground">{s.nim}</p>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label={`Status ${s.name}`}>
                {STATUSES.map((st) => (
                  <Button
                    key={st}
                    type="button"
                    variant="outline"
                    // A tick made while saving would be dropped when the saved list restarts the form
                    disabled={!view.editable || save.isPending}
                    aria-pressed={s.status === st}
                    aria-label={`${ATTENDANCE_LABELS[st]} ${s.name}`}
                    className={s.status === st ? `${TONE[st]} border-transparent hover:opacity-90` : ''}
                    onClick={() => set(s.studentProfileId, st)}
                  >
                    {ATTENDANCE_LABELS[st]}
                  </Button>
                ))}
                {/* Always takes its space, so the status buttons don't shift under the pointer once one is set */}
                {view.editable && (
                  // An icon, so the four statuses and it fit one line at 360px
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    title="Kosongkan"
                    className={s.status ? '' : 'invisible'}
                    aria-hidden={!s.status}
                    tabIndex={s.status ? undefined : -1}
                    disabled={save.isPending}
                    aria-label={`Kosongkan ${s.name}`}
                    onClick={() => set(s.studentProfileId, null)}
                  >
                    <X />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {view.editable && (
        <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-background py-3">
          {dirty && <span className="mr-auto self-center text-sm text-amber-700 dark:text-amber-400">Belum disimpan</span>}
          <Button disabled={!dirty || save.isPending} onClick={submit}>
            Simpan
          </Button>
        </div>
      )}
    </div>
  )
}
