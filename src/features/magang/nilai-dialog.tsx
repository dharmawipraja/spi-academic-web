import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { XIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { SearchPicker } from '@/components/search-picker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { DiscardDialog } from '@/components/unsaved-changes'
import { useLecturers } from '@/features/employees/use-lecturers'
import { api, ApiError, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { EXAM_LABELS, type Exam, GRADER_ROLE_LABELS, type GraderRole, hasTugasAkhir } from '@/lib/labels'
import { PASS_RULE_TEXT, nilaiText } from '@/lib/magang'
import { ASPECT_LABELS, type Aspect, aspectsOf, EXAM_WEIGHTS, graderChange, parseScoreInput, scoreText, typeInto, type TypedCell } from '@/lib/nilai'
import { refreshStudentViews } from '@/lib/student-views'
import { examBlocked } from '@/lib/entry-actions'

type Student = components['schemas']['StudentSummary']
type ExamNilai = components['schemas']['ExamNilai']
type Grader = ExamNilai['graders'][number]
type Change = NonNullable<Exclude<ReturnType<typeof graderChange>, 'invalid'>>

const ROLES = Object.keys(GRADER_ROLE_LABELS) as GraderRole[]
// A D3's tugas akhir before anything of it is saved: the API has no row yet, and picking its first dosen makes one
const NOTHING_YET: ExamNilai = { weights: EXAM_WEIGHTS, graders: ROLES.map((role) => ({ role, dosen: null, scores: {}, result: null })), average: null, done: 0 }
const nilaiKey = (id: string) => ['students', id, 'nilai']

/**
 * Isi nilai for one student back from magang (SPI's exam forms): per exam (the ujian laporan magang; D3's tugas akhir too) a
 * Pembimbing table (3 aspects) and a Penguji table (Penguji 1 and 2, 5 aspects under Laporan and Seminar), each dosen with their
 * result, and the exam's nilai (the average of the three) under them. Each row saves on its own, as a dosen's scorecard does on Grain or Workable.
 */
// onSaved: after each save, for a list whose rows a nilai can move to another list
export function NilaiDialog({ student: s, readOnly = false, onSaved, onClose }: { student: Student; readOnly?: boolean; onSaved?: () => void; onClose: () => void }) {
  const nilai = useQuery({
    queryKey: nilaiKey(s.id),
    // Never a cached copy on reopen: a dosen may have saved parts since, and the diff is against what is shown
    gcTime: 0,
    queryFn: async () => unwrap(await api.GET('/api/students/{id}/nilai', { params: { path: { id: s.id } } })),
  })
  // Each grader row saves on its own, so each says whether it holds something unsaved; while one does, a stray tap or Escape
  // doesn't close, and the X or Tutup asks first (SAK-28)
  const [dirtyRows, setDirtyRows] = useState<ReadonlySet<string>>(new Set())
  const onDirty = useCallback((key: string, dirty: boolean) => setDirtyRows((d) => {
    if (d.has(key) === dirty) return d
    const next = new Set(d)
    if (dirty) next.add(key)
    else next.delete(key)
    return next
  }), [])
  const dirty = dirtyRows.size > 0
  const [asking, setAsking] = useState(false)
  const close = () => (dirty ? setAsking(true) : onClose())
  return (
    <>
      <Dialog open onOpenChange={(open) => !open && close()}>
        <DialogContent className="sm:max-w-4xl lg:max-w-6xl" onInteractOutside={(e) => dirty && e.preventDefault()} onEscapeKeyDown={(e) => dirty && e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{readOnly ? 'Nilai' : 'Isi nilai'}</DialogTitle>
            <DialogDescription>
              {readOnly ? `${s.name}: hasil tiap dosen dan nilainya, rata-rata hasil ketiga dosen.` : <>{s.name}: tiap dosen mengisi aspek nilainya, lalu Simpan di barisnya. Hasil tiap dosen dihitung dari bobot; nilainya rata-rata hasil ketiga
              dosen, lulus bila {PASS_RULE_TEXT}.</>}
            </DialogDescription>
          </DialogHeader>
          {!nilai.data ? (
            <p className={nilai.isError ? 'text-destructive' : 'text-muted-foreground'}>{nilai.isError ? nilai.error.message : 'Memuat...'}</p>
          ) : readOnly ? (
            <>
              {nilai.data.ujianLaporan && <ExamView exam="ujian_laporan" nilai={nilai.data.ujianLaporan} />}
              {nilai.data.tugasAkhir && <ExamView exam="tugas_akhir" nilai={nilai.data.tugasAkhir} />}
            </>
          ) : (
            <>
              {/* Locked (a magang carried from a Lulus D2, SAK-36): shown as it stands, with why, instead of boxes every save refuses */}
              {nilai.data.ujianLaporan && nilai.data.ujianLaporanLocked ? (
                <div className="flex flex-col gap-2">
                  <ExamView exam="ujian_laporan" nilai={nilai.data.ujianLaporan} />
                  <p className="text-sm text-muted-foreground">{nilai.data.ujianLaporanLocked}</p>
                </div>
              ) : nilai.data.ujianLaporan ? (
                <ExamTable student={s} exam="ujian_laporan" nilai={nilai.data.ujianLaporan} blocked={examBlocked(s, 'ujian_laporan')} onDirty={onDirty} onSaved={onSaved} />
              ) : (
                <section>
                  <h3 className="font-medium">{EXAM_LABELS.ujian_laporan}</h3>
                  <p className="text-muted-foreground">Belum ada magang yang selesai (Kembali dari tempat magang).</p>
                </section>
              )}
              {/* Parts held until the tugas akhir is uploaded, as the API refuses them (TUGAS_AKHIR_BELUM_ADA); dosen pickable ahead */}
              {hasTugasAkhir(s.level) && <ExamTable student={s} exam="tugas_akhir" nilai={nilai.data.tugasAkhir ?? NOTHING_YET} blocked={examBlocked(s, 'tugas_akhir')} onDirty={onDirty} onSaved={onSaved} />}
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {asking && <DiscardDialog what="nilai" onConfirm={onClose} onClose={() => setAsking(false)} />}
    </>
  )
}

/** One exam for those who only read it (Pimpinan; after Lulus): each dosen's result, then the nilai, as Grain's scorecard lists each grader */
function ExamView({ exam, nilai }: { exam: Exam; nilai: ExamNilai }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-medium">{EXAM_LABELS[exam]}</h3>
      <ul className="divide-y rounded-md border text-sm">
        {nilai.graders.map((g) => (
          <li key={g.role} className="flex items-baseline justify-between gap-3 px-3 py-2">
            <span className="min-w-0 wrap-break-word">
              {GRADER_ROLE_LABELS[g.role]} · {g.dosen?.name ?? 'belum ada dosen'}
            </span>
            <span className="shrink-0 tabular-nums">{g.result === null ? 'belum lengkap' : nilaiText(g.result)}</span>
          </li>
        ))}
        <li className="flex items-baseline justify-between gap-3 px-3 py-2 font-medium">
          <span>Nilai</span>
          <span className="tabular-nums">{nilai.average === null ? `${nilai.done} dari 3 dosen` : nilaiText(nilai.average)}</span>
        </li>
      </ul>
    </section>
  )
}

type OnDirty = (key: string, dirty: boolean) => void

function ExamTable({ student, exam, nilai, blocked, onDirty, onSaved }: { student: Student; exam: Exam; nilai: ExamNilai; blocked: string | null; onDirty: OnDirty; onSaved?: () => void }) {
  // A group's roles share one form (aspectsOf), so its first role names the aspects
  const group = (title: string, roles: [GraderRole, ...GraderRole[]], weights: Partial<Record<Aspect, number>>) => (
    <GraderTable
      key={title}
      title={title}
      aspects={aspectsOf(roles[0])}
      weights={weights}
      graders={nilai.graders.filter((g) => roles.includes(g.role))}
      all={nilai.graders}
      student={student}
      exam={exam}
      blocked={!!blocked}
      onDirty={onDirty}
      onSaved={onSaved}
    />
  )
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h3 className="font-medium">{EXAM_LABELS[exam]}</h3>
      {group('Pembimbing', ['pembimbing'], nilai.weights.pembimbing)}
      {group('Penguji', ['penguji_1', 'penguji_2'], nilai.weights.penguji)}
      {blocked && <p className="text-muted-foreground">{blocked}</p>}
      <p role="status" className="font-medium">
        {nilai.average !== null ? `Nilai: ${nilaiText(nilai.average)}` : `${nilai.done} dari 3 dosen`}
      </p>
    </section>
  )
}

function GraderTable({ title, aspects, weights, graders, all, student, exam, blocked, onDirty, onSaved }: { title: string; aspects: readonly Aspect[]; weights: Partial<Record<Aspect, number>>; graders: Grader[]; all: Grader[]; student: Student; exam: Exam; blocked: boolean; onDirty: OnDirty; onSaved?: () => void }) {
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-muted-foreground">{title}</h4>
      {/* Scrolls sideways inside its border on a phone, never the dialog, as the kelas kuliah nilai sheet does */}
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full">
          <thead className="bg-muted/50 text-left">
            {aspects.length > 3 && (
              // SPI's penguji form: the first three aspects grade the laporan, the last two the seminar
              <tr>
                <td colSpan={2}><span className="sr-only">Peran dan dosen</span></td>
                <th scope="colgroup" colSpan={3} className="p-2 text-center">Laporan</th>
                <th scope="colgroup" colSpan={aspects.length - 3} className="p-2 text-center">Seminar</th>
                <td colSpan={2}><span className="sr-only">Hasil dan Simpan</span></td>
              </tr>
            )}
            <tr>
              <th scope="col" className="sticky left-0 bg-muted p-2">Peran</th>
              <th scope="col" className="p-2">Dosen</th>
              {aspects.map((a) => (
                <th key={a} scope="col" className="p-2 text-right">{ASPECT_LABELS[a]} ({weights[a]}%)</th>
              ))}
              <th scope="col" className="p-2 text-right">Hasil</th>
              <th scope="col" className="p-2"><span className="sr-only">Simpan</span></th>
            </tr>
          </thead>
          <tbody>
            {graders.map((g) => (
              <GraderRow
                key={g.role}
                student={student}
                exam={exam}
                g={g}
                blocked={blocked}
                onDirty={onDirty}
                onSaved={onSaved}
                // The three dosen of an exam are different people (the API's DOSEN_SAMA); the ujian laporan's pembimbing row holds the magang's own
                taken={all.flatMap((o) => (o.role !== g.role && o.dosen ? [o.dosen.id] : []))}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function GraderRow({ student: s, exam, g, blocked, taken, onDirty, onSaved }: { student: Student; exam: Exam; g: Grader; blocked: boolean; taken: string[]; onDirty: OnDirty; onSaved?: () => void }) {
  const cols = aspectsOf(g.role)
  const qc = useQueryClient()
  const lecturers = useLecturers()
  // Only what was changed here: the picked dosen (null: Kosongkan), and the boxes typed in
  const [dosen, setDosen] = useState<string | null>()
  // Each typed box keeps the aspect as it was when typing began, sent as `before`: a save made since is refused, not overwritten
  const [typed, setTyped] = useState<Partial<Record<Aspect, TypedCell>>>({})
  const change = graderChange(g, dosen, typed)
  const unsaved = change !== null
  useEffect(() => onDirty(`${exam}:${g.role}`, unsaved), [onDirty, exam, g.role, unsaved])
  useEffect(() => () => onDirty(`${exam}:${g.role}`, false), [onDirty, exam, g.role])
  const newDosen = !!change && change !== 'invalid' && 'dosenId' in change
  const removing = newDosen && dosen === null
  const role = GRADER_ROLE_LABELS[g.role]
  const id = `nilai-${exam}-${g.role}`

  const save = useMutation({
    mutationFn: async (body: Change) => unwrap(await api.PATCH('/api/magang/nilai', { body: { studentProfileId: s.id, exam, role: g.role, ...body } })),
    onSuccess: (data) => {
      qc.setQueryData(nilaiKey(s.id), data)
      refreshStudentViews(qc)
      onSaved?.()
      setDosen(undefined)
      setTyped({})
      toast.success(`${EXAM_LABELS[exam]}: ${role} disimpan`)
    },
    // Also a toast: on a phone the line under the row may be scrolled out of view beside the Simpan button
    onError: (e) => {
      toast.error(e.message)
      // Someone saved this grader meanwhile: drop what was typed so their nilai shows once reloaded
      if (e instanceof ApiError && e.code === 'NILAI_BERUBAH') {
        setTyped({})
        qc.invalidateQueries({ queryKey: nilaiKey(s.id) })
      }
    },
  })
  const submit = () => change && change !== 'invalid' && !save.isPending && save.mutate(change)
  // Parts belong to a picked dosen; a new pick is saved first, and the new dosen fills their own
  const partsOff = blocked || !g.dosen || newDosen || save.isPending
  const hadParts = Object.values(g.scores).some((v) => v !== null)
  // A dosen with no parts can be removed; one with parts keeps them until they are emptied (the API's NILAI_ADA)
  const canClear = !!g.dosen && !hadParts && dosen === undefined && !save.isPending
  const note = save.error
    ? save.error.message
    : change === 'invalid'
      ? 'Isi 0 sampai 100, paling banyak 2 desimal.'
      : removing
        ? `${g.dosen?.name} tidak lagi menjadi ${role} saat disimpan.`
        : newDosen
        ? hadParts
          ? `Nilai dari ${g.dosen?.name} di baris ini dikosongkan saat disimpan; dosen baru mengisi nilainya sendiri.`
          : 'Simpan dosennya dulu, lalu isi nilainya.'
        : null

  const box = (c: Aspect) => {
    const text = typed[c]?.text
    const changed = !newDosen && change !== null && change !== 'invalid' && 'scores' in change && c in change.scores
    return (
      <span className="relative inline-block">
        <Input
          inputMode="decimal"
          enterKeyHint="done"
          className="h-9 w-16 px-2 text-right tabular-nums"
          aria-label={`${ASPECT_LABELS[c]} ${role} ${EXAM_LABELS[exam].toLowerCase()}`}
          aria-invalid={(text !== undefined && parseScoreInput(text) === 'invalid') || undefined}
          value={text ?? scoreText(g.scores[c] ?? null)}
          disabled={partsOff}
          onChange={(e) => {
            save.reset()
            setTyped((t) => typeInto(t, c, e.target.value, g.scores[c] ?? null))
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            submit()
          }}
        />
        {changed && <span aria-hidden className="absolute -top-1 -right-1 size-2 rounded-full bg-amber-500" />}
      </span>
    )
  }

  return (
    <>
      <tr className="border-t">
        <th scope="row" className="sticky left-0 bg-popover p-2 text-left font-normal whitespace-nowrap">{role}</th>
        <td className="min-w-48 p-2">
          {exam === 'ujian_laporan' && g.role === 'pembimbing' ? (
            // The magang's own dosen pembimbing; changed with Ganti dosen pembimbing, not here
            <span>{g.dosen?.name ?? '–'}</span>
          ) : (
            <>
              <label htmlFor={id} className="sr-only">Dosen {role} {EXAM_LABELS[exam].toLowerCase()}</label>
              {/* A clear button beside the picked dosen, as 7shifts' assignee select and Calendly's Remove beside an assignee */}
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <SearchPicker
                    id={id}
                    value={dosen === undefined ? (g.dosen?.id ?? null) : dosen}
                    selectedLabel={dosen === null ? undefined : g.dosen?.name}
                    options={(lecturers.data?.items ?? []).filter((l) => !taken.includes(l.id)).map((l) => ({ value: l.id, label: l.active ? l.name : `${l.name} (tidak aktif)` }))}
                    placeholder="Pilih dosen"
                    emptyText="Tidak ada dosen yang cocok"
                    disabled={save.isPending}
                    onChange={(v) => {
                      save.reset()
                      setDosen(v)
                      setTyped({})
                    }}
                  />
                </div>
                {canClear && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    title="Kosongkan"
                    aria-label={`Kosongkan dosen ${role} ${EXAM_LABELS[exam].toLowerCase()}`}
                    onClick={() => {
                      save.reset()
                      setDosen(null)
                      setTyped({})
                    }}
                  >
                    <XIcon />
                  </Button>
                )}
              </div>
            </>
          )}
        </td>
        {cols.map((c) => (
          <td key={c} className="p-2 text-right">{box(c)}</td>
        ))}
        <td className="p-2 text-right tabular-nums">{nilaiText(g.result)}</td>
        <td className="p-2">
          <Button type="button" size="sm" disabled={!change || change === 'invalid' || save.isPending} onClick={submit}>
            {save.isPending ? 'Menyimpan…' : 'Simpan'}
          </Button>
        </td>
      </tr>
      {note && (
        <tr>
          {/* Under its row, so it is clear which dosen it is about */}
          <td colSpan={cols.length + 4} className="px-2 pb-2">
            <p role={save.error ? 'alert' : undefined} className={`wrap-break-word ${save.error || change === 'invalid' ? 'text-destructive' : 'text-muted-foreground'}`}>
              {note}
            </p>
          </td>
        </tr>
      )}
    </>
  )
}
