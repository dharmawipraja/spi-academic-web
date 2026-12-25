import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MapPinIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { FileDownload } from '@/components/file-download'
import { Pager } from '@/components/pager'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DiscardDialog } from '@/components/unsaved-changes'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api, ApiError, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { formatTanggal } from '@/lib/format'
import { EXAM_LABELS, GRADER_ROLE_LABELS, LEVEL_LABELS } from '@/lib/labels'
import { PASS_RULE_TEXT, examNilaiText, nilaiPassed, nilaiText } from '@/lib/magang'
import { ASPECT_LABELS, type Aspect, PEMBIMBING_INDICATORS, aspectsOf, graderChange, parseScoreInput, scoreText, typeInto, type TypedCell } from '@/lib/nilai'

type Row = components['schemas']['NilaiStudent']
const PAGE_SIZE = 50

// Still missing a part that is this dosen's to give (their result is empty until every part with a weight is in), once the document is in
const todo = (r: Row) => r.result === null && !!r.document
// A student comes once per exam this dosen grades
const rowKey = (r: Row) => `${r.id}-${r.exam}`
const DOCS = { ujian_laporan: { doc: 'laporan', name: 'laporan akhir' }, tugas_akhir: { doc: 'tugas-akhir', name: 'tugas akhir' } } as const
const resultText = (n: number | null) => (n === null ? 'belum lengkap' : nilaiText(n))

/**
 * A dosen's own Nilai page (SPI, 2026-12-05): one card per student and exam they grade, the ujian laporan magang (as the
 * magang's pembimbing, or penguji 1 or 2) and D3's tugas akhir, at 360px too. Each dosen fills the aspects of their own role; the
 * exam's nilai is the average of the three dosen's results. Those still to grade come first, as Google Classroom's
 * "To review" lists work waiting for a grade, with how many of the graders are done.
 */
export function DosenNilaiPage() {
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<Row | null>(null)
  const { data, isLoading } = useQuery({
    queryKey: ['nilai-students', page],
    queryFn: async () => unwrap(await api.GET('/api/me/nilai-students', { params: { query: { page, pageSize: PAGE_SIZE } } })),
    placeholderData: keepPreviousData,
  })
  if (isLoading) return <p className="text-muted-foreground">Memuat...</p>
  // A failed reload keeps the cards, and the dialog open over them with what was typed
  if (!data) return <p className="text-sm text-destructive">Gagal memuat mahasiswa yang Anda nilai.</p>
  // The owner, 2026-12-05: what a dosen grades as pembimbing apart from what they grade as penguji (1 or 2)
  const asPembimbing = data.items.filter((r) => r.role === 'pembimbing')
  const asPenguji = data.items.filter((r) => r.role !== 'pembimbing')
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Nilai ujian laporan magang & tugas akhir</h1>
        <p className="text-sm text-muted-foreground">
          Mahasiswa yang laporan akhirnya (dan tugas akhir D3-nya) Anda nilai sebagai pembimbing atau penguji, satu kartu per ujian. Tiap dosen mengisi nilai tiap aspeknya
          sendiri; nilai akhirnya rata-rata hasil ketiga dosen, lulus bila {PASS_RULE_TEXT}. Mahasiswa bimbingan Anda muncul setelah kembali dari tempat
          magang, dan yang sudah Lulus tidak tampil lagi. Nilai mata kuliah diisi di Kelas kuliah saya.
        </p>
      </div>
      {data.total === 0 && <p className="text-muted-foreground">Belum ada mahasiswa yang perlu Anda nilai.</p>}
      {asPembimbing.length > 0 && <RoleSection title="Sebagai pembimbing" rows={asPembimbing} onOpen={setOpen} />}
      {asPenguji.length > 0 && <RoleSection title="Sebagai penguji" rows={asPenguji} onOpen={setOpen} />}
      {/* Also past the last page, after cards left (a Lulus), so the way back stays */}
      {(data.total > PAGE_SIZE || page > 1) && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} unit="nilai" />}
      {open && <DosenNilaiDialog row={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** One role's cards, those still to grade first */
function RoleSection({ title, rows, onOpen }: { title: string; rows: Row[]; onOpen: (r: Row) => void }) {
  const waiting = rows.filter(todo)
  const noDocument = rows.filter((r) => !r.document)
  const done = rows.filter((r) => !todo(r) && r.document)
  return (
    <section className="flex flex-col gap-3">
      {/* No count: it would be this page's only */}
      <h2 className="text-base font-semibold">{title}</h2>
      {waiting.length > 0 && <Group title="Perlu dinilai" rows={waiting} onOpen={onOpen} />}
      {noDocument.length > 0 && <Group title="Menunggu dokumen" rows={noDocument} onOpen={onOpen} />}
      {done.length > 0 && <Group title="Sudah dinilai" rows={done} onOpen={onOpen} />}
    </section>
  )
}

function Group({ title, rows, onOpen }: { title: string; rows: Row[]; onOpen: (r: Row) => void }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">
        {title} ({rows.length})
      </h3>
      {rows.map((r) => (
        <div key={rowKey(r)} className="flex flex-col gap-1 rounded-md border p-3">
          <span className="text-sm text-muted-foreground">
            {EXAM_LABELS[r.exam]} · {GRADER_ROLE_LABELS[r.role]}
          </span>
          <span className="font-medium wrap-break-word">{r.name}</span>
          <span className="text-sm text-muted-foreground">
            <span className="font-mono">{r.nim}</span> · <span title={r.jurusan.name}>{r.jurusan.code}</span> {LEVEL_LABELS[r.level as keyof typeof LEVEL_LABELS] ?? r.level}
          </span>
          <span className="flex items-center gap-1.5 text-sm">
            <MapPinIcon role="img" aria-label="Tempat magang" className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="wrap-break-word">
              {r.ojtPartner}
              {r.returnedOn && ` · kembali ${formatTanggal(r.returnedOn)}`}
            </span>
          </span>
          {r.document && <DocDownload id={r.id} doc={DOCS[r.exam].doc} label={`Unduh ${DOCS[r.exam].name} · diterima ${formatTanggal(r.document.receivedOn)}`} />}
          {/* Stacked on a phone, so the labels never squeeze the nilai */}
          <dl className="mt-1 grid gap-x-3 text-sm sm:grid-cols-[auto_1fr]">
            <dt className="text-muted-foreground">Hasil Anda</dt>
            <dd>{resultText(r.result)}</dd>
            <dt className="text-muted-foreground">Nilai akhir</dt>
            <dd className={r.average !== null && !nilaiPassed(r.average) ? 'text-destructive' : undefined}>{examNilaiText(r)}</dd>
          </dl>
          {r.document ? (
            <Button variant={todo(r) ? 'default' : 'outline'} size="sm" className="mt-1 min-h-11 self-start md:min-h-8" onClick={() => onOpen(r)}>
              {todo(r) ? 'Isi nilai' : 'Ubah nilai'}
            </Button>
          ) : (
            // A pembimbing sees the student once back; the parts wait for the laporan (the API's LAPORAN_BELUM_ADA)
            <p className="mt-1 text-sm text-muted-foreground">Nilainya diisi setelah laporan akhirnya diterima.</p>
          )}
        </div>
      ))}
    </section>
  )
}

/** The PDF through the API (no Drive access needed); an error shows as a toast, not as a saved file */
function DocDownload({ id, doc, label }: { id: string; doc: 'laporan' | 'tugas-akhir'; label: string }) {
  return <FileDownload label={label} fallbackName={`${doc}.pdf`} load={() => api.GET('/api/me/nilai-students/{id}/{doc}', { params: { path: { id, doc } }, parseAs: 'blob' })} />
}

/** The dosen's own aspects of one exam, with the weights; only the parts changed are sent. */
function DosenNilaiDialog({ row: s, onClose }: { row: Row; onClose: () => void }) {
  const qc = useQueryClient()
  // What was typed, with each aspect as the dialog opened (sent as `before`, so a save made since is refused)
  const [typed, setTyped] = useState<Partial<Record<Aspect, TypedCell>>>({})
  const [tried, setTried] = useState(false)
  const change = graderChange({ role: s.role, dosen: null, scores: s.scores }, undefined, typed)
  // Typed scores aren't dropped by a stray tap, Escape, the X or Batal: those ask first (SAK-28)
  const [asking, setAsking] = useState(false)
  const dirty = change !== null
  const close = () => (dirty ? setAsking(true) : onClose())
  const save = useMutation({
    mutationFn: async (body: { scores: Partial<Record<Aspect, number | null>>; before: Partial<Record<Aspect, number | null>> }) =>
      unwrap(await api.PATCH('/api/me/nilai', { body: { studentProfileId: s.id, exam: s.exam, ...body } })),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['nilai-students'] })
      toast.success(`Nilai ${s.name} disimpan · hasil Anda ${resultText(data.result)}`)
      onClose()
    },
    // Staf Akademik saved one of these meanwhile: this dialog holds the row as it opened, so it closes with the message and
    // the list reloads; opening it again shows theirs
    onError: (e) => {
      if (!(e instanceof ApiError && e.code === 'NILAI_BERUBAH')) return
      toast.error(e.message)
      qc.invalidateQueries({ queryKey: ['nilai-students'] })
      onClose()
    },
  })
  const submit = () => {
    setTried(true)
    if (change === 'invalid' || save.isPending) return
    // Nothing changed: nothing to save
    if (!change?.scores) return onClose()
    save.mutate({ scores: change.scores, before: change.before })
  }
  return (
    <>
      <Dialog open onOpenChange={(o) => !o && !save.isPending && close()}>
        <DialogContent onInteractOutside={(e) => (dirty || save.isPending) && e.preventDefault()} onEscapeKeyDown={(e) => (dirty || save.isPending) && e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>Nilai {s.name}</DialogTitle>
            <DialogDescription>
              {EXAM_LABELS[s.exam]} · {GRADER_ROLE_LABELS[s.role]}. Isi nilai tiap aspek Anda, 0 sampai 100. Hasil Anda dihitung dari bobotnya; nilai akhirnya rata-rata
              hasil ketiga dosen, lulus bila {PASS_RULE_TEXT}. Staf Akademik masih bisa memperbaikinya.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
            noValidate
          >
            <FieldGroup>
              {aspectsOf(s.role).map((c) => {
                const text = typed[c]?.text
                const invalid = tried && text !== undefined && parseScoreInput(text) === 'invalid'
                const id = `nilai-${c}`
                const hint = PEMBIMBING_INDICATORS[c]
                return (
                  <Field key={c} data-invalid={invalid}>
                    <FieldLabel htmlFor={id}>
                      {ASPECT_LABELS[c]} <span className="font-normal text-muted-foreground">· bobot {s.weights[c]}%</span>
                    </FieldLabel>
                    {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
                    <div className="flex items-center gap-2">
                      <Input
                        id={id}
                        inputMode="decimal"
                        className="w-24"
                        aria-invalid={invalid || undefined}
                        aria-describedby={hint ? `${id}-hint` : undefined}
                        value={text ?? scoreText(s.scores[c] ?? null)}
                        disabled={save.isPending}
                        onChange={(e) => setTyped((t) => typeInto(t, c, e.target.value, s.scores[c] ?? null))}
                      />
                      <span className="text-sm text-muted-foreground">/ 100</span>
                    </div>
                    {invalid && <FieldError>Isi 0 sampai 100, paling banyak 2 angka di belakang koma.</FieldError>}
                  </Field>
                )
              })}
            </FieldGroup>
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 text-sm">
              <dt className="text-muted-foreground">Hasil Anda</dt>
              <dd>{resultText(s.result)}</dd>
              <dt className="text-muted-foreground">Nilai akhir</dt>
              <dd>{s.done === 3 ? examNilaiText(s) : `setelah ketiga dosen mengisi (${examNilaiText(s)})`}</dd>
            </dl>
            {save.error && (
              <p role="alert" className="mt-3 text-sm wrap-break-word text-destructive">
                {save.error.message}
              </p>
            )}
            <DialogFooter className="mt-4">
              <Button type="button" variant="outline" className="min-h-11 md:min-h-8" disabled={save.isPending} onClick={close}>
                Batal
              </Button>
              <Button type="submit" className="min-h-11 md:min-h-8" disabled={save.isPending}>
                {save.isPending ? 'Menyimpan…' : 'Simpan nilai'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {asking && <DiscardDialog what="nilai" onConfirm={onClose} onClose={() => setAsking(false)} />}
    </>
  )
}
