import { Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { type PickerOption, SearchPicker } from '@/components/search-picker'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useLecturers } from '@/features/employees/use-lecturers'
import { usePartnerOptions } from '@/features/partners/use-partner-options'
import { useActionOutcome } from '@/hooks/use-action-outcome'
import { api, unwrap } from '@/lib/api/client'
import type { ActionWords } from '@/lib/bulk-result'
import { MIN_DAY, formatTanggal, todayWita } from '@/lib/format'
import { dateError, kasirText, type LuluskanResult, type MagangBulkResult, type MagangTarget, namesLine } from '@/lib/magang'
import { refreshStudentViews } from '@/lib/student-views'

export type Named = { id: string; name: string }

// What the four magang dialogs share. `current` is one student's place and pembimbing: the picker starts on it, and keeps
// it as an option when the list lacks it (an inactive dosen, a Mitra the search doesn't show). `placeSince` is the day
// that place began (Mulai for the first place), null when unknown. `names` are the ticked students known to the page,
// for a bulk confirm; `kelas` is one student's kelas, for Kembali; `again` (how the last magang ended) makes Mulai magang "Mulai magang lagi".
export type MagangDialogProps = {
  target: MagangTarget
  count: number
  name?: string
  names?: string[]
  again?: 'berhenti' | null
  current?: { ojtPartner?: Named | null; supervisor?: Named | null; placeSince?: string | null; kelas?: string | null }
  onDone: (r: MagangBulkResult | LuluskanResult) => void
  onClose: () => void
}

/** The frame of a magang dialog: who it is for, the fields, and a submit that names the action and how many students. */
export function MagangDialog({ title, count, name, names, canSave, send, onDone, onClose, children }: Pick<MagangDialogProps, 'count' | 'name' | 'names' | 'onDone' | 'onClose'> & { title: string; canSave: boolean; send: () => Promise<MagangBulkResult | LuluskanResult>; children: ReactNode }) {
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: send,
    onSuccess: (r) => {
      refreshStudentViews(qc)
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
export function SupervisorField({ id = 'supervisor', value, current, all, label = 'Dosen pembimbing', placeholder = 'Pilih dosen pembimbing', clears, onChange }: { id?: string; value: string | null; current?: Named | null; all?: boolean; label?: string; placeholder?: string; clears?: boolean; onChange: (id: string) => void }) {
  const lecturers = useLecturers({ all })
  const options = withCurrent((lecturers.data?.items ?? []).map((l) => ({ value: l.id, label: l.active ? l.name : `${l.name} (tidak aktif)`, hint: `${l.supervising} mahasiswa` })), current)
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <SearchPicker id={id} value={value} options={options} placeholder={placeholder} emptyText="Tidak ada dosen yang cocok" onChange={onChange} />
      {/* The API empties the pembimbing's ujian laporan parts whenever the magang's dosen pembimbing changes */}
      {clears && <FieldDescription>Nilai ujian laporan magang dari pembimbing sebelumnya dikosongkan.</FieldDescription>}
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
      <Input id={id} type="date" className="w-48" min={min ?? MIN_DAY} max={todayWita()} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} />
      {/* The error as a FieldError, so the invalid input points at it and a screen reader says why */}
      {error ? <FieldError>{error}</FieldError> : note && <FieldDescription>{note}</FieldDescription>}
    </Field>
  )
}

type MagangAction = 'start' | 'finish' | 'move' | 'supervisor'
type Reported = MagangAction | 'luluskan'

type UndoStep = 'mulai' | 'kembali' | 'lulus'
// Each action's name, what a toast says it did (`who` is a name or "3 mahasiswa"), and the step that undoes it
const ACTIONS: Record<Reported, ActionWords & { undo?: UndoStep }> = {
  start: { title: 'Mulai magang', done: (w) => `${w} mulai magang`, undo: 'mulai' },
  finish: { title: 'Kembali dari tempat magang', done: (w) => `${w} kembali dari tempat magang`, undo: 'kembali' },
  move: { title: 'Pindah tempat', done: (w) => `${w} pindah tempat` },
  supervisor: { title: 'Ganti dosen pembimbing', done: (w) => `Dosen pembimbing ${w} diganti` },
  luluskan: { title: 'Luluskan', done: (w) => `${w} diluluskan`, undo: 'lulus' },
}
const UNDONE: Record<UndoStep, ActionWords> = {
  mulai: { title: 'Urungkan mulai magang', done: (w) => `Mulai magang ${w} diurungkan` },
  kembali: { title: 'Urungkan kembali dari tempat magang', done: (w) => `Kembali dari tempat magang ${w} diurungkan` },
  lulus: { title: 'Urungkan lulus', done: (w) => `Lulus ${w} diurungkan` },
}

/**
 * Shows what a magang action did (`useActionOutcome`), with Urungkan after Mulai, Kembali or Luluskan. `name` for one
 * student; `fromTicks` when run from the page's ticks, which `pick` sets. `show` reports another magang answer in its own
 * words (the card's Urungkan). The caller renders `dialog`.
 */
// oxlint-disable-next-line react/only-export-components -- a hook shared with the dialogs above; fast refresh reloads this file whole
export function useMagangOutcome(pick?: (ids: string[]) => void) {
  const qc = useQueryClient()
  const outcome = useActionOutcome(pick)
  // The toast outlives the page, so the refetch and the result sit on the mutation itself, which runs after an unmount too
  const undo = useMutation({
    mutationFn: async (p: { ids: string[]; step: UndoStep; name?: string }) =>
      p.step === 'lulus' ? unwrap(await api.POST('/api/magang/lulus/undo', { body: { ids: p.ids } })) : unwrap(await api.POST('/api/magang/undo', { body: { ids: p.ids, step: p.step } })),
    onSuccess: (r, p) => {
      refreshStudentViews(qc)
      outcome.report(r, UNDONE[p.step], { name: p.name })
    },
  })
  /** Urungkan undoes exactly the students the API says it changed, also after a whole-filter action. */
  const report = (action: Reported, r: MagangBulkResult | LuluskanResult, o: { name?: string; fromTicks?: boolean } = {}) => {
    const step = ACTIONS[action].undo
    outcome.report(r, ACTIONS[action], {
      ...o,
      // Luluskan's answer says when kasir was read
      note: 'kasirSyncedAt' in r ? kasirText(r.kasirSyncedAt) : undefined,
      undo: step && r.changedIds.length ? () => undo.mutateAsync({ ids: r.changedIds, step, name: o.name }).then(() => undefined) : undefined,
    })
  }
  return { report, show: outcome.report, dialog: outcome.dialog }
}
