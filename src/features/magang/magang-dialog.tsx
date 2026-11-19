import { Link } from '@tanstack/react-router'
import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { BulkResultDialog } from '@/components/bulk-result-dialog'
import { type PickerOption, SearchPicker } from '@/components/search-picker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useLecturers, usePartnerOptions } from '@/features/master/lookups'
import { api, unwrap } from '@/lib/api/client'
import { selectionAfter, summarizeBulk } from '@/lib/bulk-result'
import { formatTanggal, todayWita } from '@/lib/format'
import { dateError, kasirText, type LuluskanResult, type MagangBulkResult, type MagangTarget, namesLine } from '@/lib/magang'
import { undoToast } from '@/lib/undo-toast'

export type Named = { id: string; name: string }

// What the four magang dialogs share. `current` is one student's place and pembimbing: the picker starts on it, and keeps
// it as an option when the list lacks it (an inactive dosen, a Mitra the search doesn't show). `placeSince` is the day
// that place began (Mulai for the first place), null when unknown. `names` are the ticked students known to the page,
// for a bulk confirm; `kelas` is one student's kelas, for Kembali; `again` makes Mulai magang "Mulai magang lagi".
export type MagangDialogProps = {
  target: MagangTarget
  count: number
  name?: string
  names?: string[]
  again?: boolean
  current?: { ojtPartner?: Named | null; supervisor?: Named | null; placeSince?: string | null; kelas?: string | null }
  onDone: (r: MagangBulkResult | LuluskanResult) => void
  onClose: () => void
}

// A magang step changes the lists, the dosen's own list and each dosen's count of students
const invalidateMagang = (qc: QueryClient) => {
  qc.invalidateQueries({ queryKey: ['students'] })
  qc.invalidateQueries({ queryKey: ['supervised-students'] })
  qc.invalidateQueries({ queryKey: ['lecturers'] })
}

/** The frame of a magang dialog: who it is for, the fields, and a submit that names the action and how many students. */
export function MagangDialog({ title, count, name, names, canSave, send, onDone, onClose, children }: Pick<MagangDialogProps, 'count' | 'name' | 'names' | 'onDone' | 'onClose'> & { title: string; canSave: boolean; send: () => Promise<MagangBulkResult | LuluskanResult>; children: ReactNode }) {
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: send,
    onSuccess: (r) => {
      invalidateMagang(qc)
      onDone(r)
    },
    onError: (e) => toast.error(e.message),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="wrap-break-word">{name ?? (names?.length ? `${count} mahasiswa: ${namesLine(names, count)}` : `${count} mahasiswa dipilih`)}</DialogDescription>
          </DialogHeader>
          <FieldGroup>{children}</FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={!canSave || save.isPending}>
              {count > 1 ? `${title} untuk ${count} mahasiswa` : title}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const withCurrent = (options: PickerOption[], current?: Named | null): PickerOption[] =>
  current && !options.some((o) => o.value === current.id) ? [...options, { value: current.id, label: current.name }] : options

/** Tempat magang from the Mitra, searched on the server. `addLink` points staff to the Mitra page for one that is missing (a dosen can't open it). */
export function PartnerField({ value, current, addLink, label = 'Tempat magang', onChange }: { value: string | null; current?: Named | null; addLink: boolean; label?: string; onChange: (id: string) => void }) {
  const [search, setSearch] = useState('')
  const partners = usePartnerOptions(search)
  // A Mitra whose MoU has ended is a warning, not a refusal
  const options = withCurrent((partners.data?.items ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.mouEndedOn ? `MoU berakhir ${formatTanggal(p.mouEndedOn)}` : undefined })), current)
  return (
    <Field>
      <FieldLabel htmlFor="ojtPartner">{label}</FieldLabel>
      <SearchPicker
        id="ojtPartner"
        value={value}
        options={options}
        placeholder="Pilih tempat magang"
        searchPlaceholder="Cari nama tempat…"
        emptyText="Tidak ada tempat yang cocok"
        onChange={onChange}
        onSearch={setSearch}
        footer={
          addLink && (
            <Link to="/manajemen/mitra" target="_blank" className="border-t px-3 py-2 text-sm underline">
              Tidak ada? Tambah di halaman Mitra
            </Link>
          )
        }
      />
    </Field>
  )
}

/** Dosen pembimbing, each with how many students they supervise now. Staff only: a dosen may not list lecturers. `all` adds the inactive dosen, marked, for an ended magang's Perbaiki. */
export function SupervisorField({ value, current, all, label = 'Dosen pembimbing', onChange }: { value: string | null; current?: Named | null; all?: boolean; label?: string; onChange: (id: string) => void }) {
  const lecturers = useLecturers({ all })
  const options = withCurrent((lecturers.data?.items ?? []).map((l) => ({ value: l.id, label: l.active ? l.name : `${l.name} (tidak aktif)`, hint: `${l.supervising} mahasiswa` })), current)
  return (
    <Field>
      <FieldLabel htmlFor="supervisor">{label}</FieldLabel>
      <SearchPicker id="supervisor" value={value} options={options} placeholder="Pilih dosen pembimbing" emptyText="Tidak ada dosen yang cocok" onChange={onChange} />
    </Field>
  )
}

/** A Mulai, Kembali or Pindah date, today by default; never later, as the API refuses it, and not before `min` when given. */
export function DateField({ id, label, value, min, note, unchangedBlank, onChange }: { id: string; label: string; value: string; min?: string; note?: string; unchangedBlank?: boolean; onChange: (date: string) => void }) {
  // An imported magang may have no Mulai; left as it is, that is not an error
  const error = unchangedBlank && !value ? undefined : dateError(value, undefined, min)
  if (unchangedBlank && !value) note = 'Belum diketahui; isi bila tahu.'
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} type="date" className="w-48" min={min ?? '2000-01-01'} max={todayWita()} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} />
      {/* The error as a FieldError, so the invalid input points at it and a screen reader says why */}
      {error ? <FieldError>{error}</FieldError> : note && <FieldDescription>{note}</FieldDescription>}
    </Field>
  )
}

export type MagangAction = 'start' | 'finish' | 'move' | 'supervisor'
// Luluskan is the Magang page's alone (Menunggu lunas); the student page's card has no use for it here
type Reported = MagangAction | 'luluskan'

type UndoStep = 'mulai' | 'kembali' | 'lulus'
type Said = { title: string; done: (n: number) => string }
// Each action's name, what a toast says it did, and the step that undoes it (Mulai and Kembali only)
const ACTIONS: Record<Reported, Said & { undo?: UndoStep }> = {
  start: { title: 'Mulai magang', done: (n) => `${n} mahasiswa mulai magang`, undo: 'mulai' },
  finish: { title: 'Kembali dari tempat magang', done: (n) => `${n} mahasiswa kembali dari tempat magang`, undo: 'kembali' },
  move: { title: 'Pindah tempat', done: (n) => `${n} mahasiswa pindah tempat` },
  supervisor: { title: 'Ganti dosen pembimbing', done: (n) => `Dosen pembimbing ${n} mahasiswa diganti` },
  luluskan: { title: 'Luluskan', done: (n) => `${n} mahasiswa diluluskan`, undo: 'lulus' },
}
const UNDONE: Record<UndoStep, Said> = {
  mulai: { title: 'Urungkan mulai magang', done: (n) => `Mulai magang ${n} mahasiswa diurungkan` },
  kembali: { title: 'Urungkan kembali dari tempat magang', done: (n) => `Kembali dari tempat magang ${n} mahasiswa diurungkan` },
  lulus: { title: 'Urungkan lulus', done: (n) => `Lulus ${n} mahasiswa diurungkan` },
}

/**
 * Shows what a magang action did, the same way whether or not anyone was skipped (spec §8): a toast for the students
 * changed, with "Urungkan" after Mulai, Kembali or Luluskan, then a dialog naming the students left out and why when there
 * are any. `dialog` must be rendered by the caller. `onPickSkipped` makes the skipped students the page's selection.
 */
// oxlint-disable-next-line react/only-export-components -- a hook shared with the dialogs above; fast refresh reloads this file whole
export function useMagangOutcome(onPickSkipped?: (ids: string[]) => void) {
  const qc = useQueryClient()
  const [shown, setShown] = useState<{ heading: string; summary: ReturnType<typeof summarizeBulk>; skippedIds: string[] } | null>(null)
  const show = ({ title, done }: Said, r: MagangBulkResult | LuluskanResult, onUndo?: () => Promise<void>) => {
    // Luluskan's answer says when kasir was read; the toast and the result both carry it
    const kasir = 'kasirSyncedAt' in r ? kasirText(r.kasirSyncedAt) : ''
    const sum = summarizeBulk(r)
    const text = r.changed ? (kasir ? `${done(r.changed)} · ${kasir}` : done(r.changed)) : ''
    // Urungkan reaches exactly the students changed, so it is offered when some were skipped too
    if (r.changed && onUndo) undoToast(text, onUndo)
    if (r.skipped.length) return setShown({ heading: title, summary: kasir ? { ...sum, title: `${sum.title} · ${kasir}` } : sum, skippedIds: selectionAfter(r) })
    if (!r.changed) return toast.info('Tidak ada yang berubah')
    if (!onUndo) toast.success(text)
  }
  // The toast outlives the page, so the refetch and the result sit on the mutation itself, which runs after an unmount too
  const undo = useMutation({
    mutationFn: async (p: { ids: string[]; step: UndoStep }) =>
      p.step === 'lulus' ? unwrap(await api.POST('/api/magang/lulus/undo', { body: { ids: p.ids } })) : unwrap(await api.POST('/api/magang/undo', { body: { ids: p.ids, step: p.step } })),
    onSuccess: (r, p) => {
      invalidateMagang(qc)
      show(UNDONE[p.step], r)
    },
  })
  /** Urungkan undoes exactly the students the API says it changed, also after a whole-filter action. */
  const report = (action: Reported, r: MagangBulkResult | LuluskanResult) => {
    const step = ACTIONS[action].undo
    show(ACTIONS[action], r, step && r.changedIds.length ? () => undo.mutateAsync({ ids: r.changedIds, step }).then(() => undefined) : undefined)
  }
  return {
    report,
    dialog: shown && <BulkResultDialog heading={shown.heading} summary={shown.summary} onClose={() => setShown(null)} onPickSkipped={onPickSkipped && (() => onPickSkipped(shown.skippedIds))} />,
  }
}
