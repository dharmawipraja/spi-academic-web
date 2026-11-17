import { Link } from '@tanstack/react-router'
import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { BulkResultDialog } from '@/components/bulk-result-dialog'
import { type PickerOption, SearchPicker } from '@/components/search-picker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useLecturers, usePartnerOptions } from '@/features/master/lookups'
import { api, unwrap } from '@/lib/api/client'
import { type SkippedStudent, summarizeBulk } from '@/lib/bulk-result'
import { todayWita } from '@/lib/format'
import { dateError, MAGANG_SKIP_TEXT, type MagangBulkResult, type MagangTarget } from '@/lib/magang'

export type Named = { id: string; name: string }

// What the four magang dialogs share. `current` is one student's place and pembimbing: the picker starts on it, and keeps
// it as an option when the list lacks it (an inactive dosen, a partner beyond the first 100). `placeSince` is the day
// that place began (Mulai for the first place), null when unknown.
export type MagangDialogProps = {
  target: MagangTarget
  count: number
  name?: string
  current?: { ojtPartner?: Named | null; supervisor?: Named | null; placeSince?: string | null }
  onDone: (r: MagangBulkResult) => void
  onClose: () => void
}

// A magang step changes the lists, the dosen's own list and each dosen's count of students
const invalidateMagang = (qc: QueryClient) => {
  qc.invalidateQueries({ queryKey: ['students'] })
  qc.invalidateQueries({ queryKey: ['supervised-students'] })
  qc.invalidateQueries({ queryKey: ['lecturers'] })
}

/** The frame of a magang dialog: who it is for, the fields, and a submit that names the action and how many students. */
export function MagangDialog({ title, count, name, canSave, send, onDone, onClose, children }: Pick<MagangDialogProps, 'count' | 'name' | 'onDone' | 'onClose'> & { title: string; canSave: boolean; send: () => Promise<MagangBulkResult>; children: ReactNode }) {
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
            <DialogDescription>{name ?? `${count} mahasiswa dipilih`}</DialogDescription>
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

/** Tempat OJT from the partners. `addLink` points staff to the Mitra page for one that is missing (a dosen can't open it). */
export function PartnerField({ value, current, addLink, onChange }: { value: string | null; current?: Named | null; addLink: boolean; onChange: (id: string) => void }) {
  const partners = usePartnerOptions()
  const options = withCurrent((partners.data?.items ?? []).map((p) => ({ value: p.id, label: p.name })), current)
  return (
    <Field>
      <FieldLabel htmlFor="ojtPartner">Tempat OJT</FieldLabel>
      <SearchPicker
        id="ojtPartner"
        value={value}
        options={options}
        placeholder="Pilih tempat OJT"
        emptyText="Tidak ada mitra yang cocok"
        onChange={onChange}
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

/** Dosen pembimbing, each with how many students they supervise now. Staff only: a dosen may not list lecturers. */
export function SupervisorField({ value, current, onChange }: { value: string | null; current?: Named | null; onChange: (id: string) => void }) {
  const lecturers = useLecturers()
  const options = withCurrent((lecturers.data?.items ?? []).map((l) => ({ value: l.id, label: l.name, hint: `${l.supervising} mahasiswa` })), current)
  return (
    <Field>
      <FieldLabel htmlFor="supervisor">Dosen pembimbing</FieldLabel>
      <SearchPicker id="supervisor" value={value} options={options} placeholder="Pilih dosen pembimbing" emptyText="Tidak ada dosen yang cocok" onChange={onChange} />
    </Field>
  )
}

/** A Mulai, Selesai or Pindah date, today by default; never later, as the API refuses it, and not before `min` when given. */
export function DateField({ id, label, value, min, note, unchangedBlank, onChange }: { id: string; label: string; value: string; min?: string; note?: string; unchangedBlank?: boolean; onChange: (date: string) => void }) {
  // An imported magang may have no Mulai; left as it is, that is not an error
  const error = unchangedBlank && !value ? undefined : dateError(value, undefined, min)
  if (unchangedBlank && !value) note = 'Belum diketahui; isi bila tahu.'
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} type="date" className="w-48" min={min ?? '2000-01-01'} max={todayWita()} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} />
      {(error || note) && <FieldDescription className={error ? 'text-destructive' : undefined}>{error ?? note}</FieldDescription>}
    </Field>
  )
}

export type MagangAction = 'start' | 'finish' | 'move' | 'supervisor'

type UndoStep = 'mulai' | 'selesai'
type Said = { title: string; done: (n: number) => string }
// Each action's name, what a toast says it did, and the step that undoes it (Mulai and Selesai only)
const ACTIONS: Record<MagangAction, Said & { undo?: UndoStep }> = {
  start: { title: 'Mulai magang', done: (n) => `${n} mahasiswa mulai magang`, undo: 'mulai' },
  finish: { title: 'Selesai magang', done: (n) => `${n} mahasiswa selesai magang`, undo: 'selesai' },
  move: { title: 'Pindah tempat', done: (n) => `${n} mahasiswa pindah tempat` },
  supervisor: { title: 'Ganti pembimbing', done: (n) => `Pembimbing ${n} mahasiswa diganti` },
}
const UNDONE: Record<UndoStep, Said> = {
  mulai: { title: 'Batalkan mulai magang', done: (n) => `Mulai magang ${n} mahasiswa dibatalkan` },
  selesai: { title: 'Batalkan selesai magang', done: (n) => `Selesai magang ${n} mahasiswa dibatalkan` },
}

/**
 * Shows what a magang action did: a toast when every student changed, with "Urungkan" after Mulai or Selesai, or a dialog
 * naming the students left out and why. `dialog` must be rendered by the caller.
 */
export function useMagangOutcome() {
  const qc = useQueryClient()
  const [shown, setShown] = useState<{ title: string; done: string; skipped: SkippedStudent[] } | null>(null)
  const show = ({ title, done }: Said, r: MagangBulkResult, onUndo?: () => void) => {
    const s = summarizeBulk(r, MAGANG_SKIP_TEXT)
    if (s.kind === 'dialog') return setShown({ title, done: `${done(s.changed)}.`, skipped: s.skipped })
    if (!s.changed) return toast.info('Tidak ada yang berubah')
    toast.success(done(s.changed), onUndo && { action: { label: 'Urungkan', onClick: onUndo } })
  }
  // The toast outlives the page, so the refetch and the result sit on the mutation itself, which runs after an unmount too
  const undo = useMutation({
    mutationFn: async (p: { ids: string[]; step: UndoStep }) => unwrap(await api.POST('/api/magang/undo', { body: p })),
    onSuccess: (r, p) => {
      invalidateMagang(qc)
      show(UNDONE[p.step], r)
    },
    onError: (e) => toast.error(e.message),
  })
  /** `ids` are the students the action was sent for; without them (a whole filter result) there is no Urungkan. */
  const report = (action: MagangAction, r: MagangBulkResult, ids?: string[]) => {
    const step = ACTIONS[action].undo
    // shortcut: Urungkan only for ticked ids; the API returns no ids for a filter target, so a whole-filter Mulai or Selesai is undone per student on the student page
    show(ACTIONS[action], r, step && ids?.length ? () => undo.mutate({ ids, step }) : undefined)
  }
  return { report, dialog: shown && <BulkResultDialog title={shown.title} done={shown.done} skipped={shown.skipped} onClose={() => setShown(null)} /> }
}
