import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ApiError, api, unwrap } from '@/lib/api/client'
import type { components } from '@/lib/api/schema'
import { type Round, fromWitaInput, isPastDeadline, toWitaInput } from '@/lib/graduation'
import { changedFields } from '@/lib/student-form'

const schema = z.object({
  name: z.string().trim().min(1, 'Nama gelombang wajib diisi').max(100),
  registrationClosesOn: z.string().min(1, 'Pendaftaran tutup wajib diisi'),
  paymentInstructions: z.string().trim().min(1, 'Cara bayar wajib diisi').max(2000),
  ceremonyAt: z.string(),
  location: z.string().trim().max(200),
})
type Values = z.infer<typeof schema>
type RoundUpdated = components['schemas']['RoundUpdated']

const textareaClass = 'min-h-24 w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50'

/**
 * "Buka gelombang baru" without `round`; Ubah gelombang with one. The date and location can stay empty (TBA). A closed round keeps its
 * Pendaftaran tutup and cara bayar. `waiting`: how many students wait for the next round, who all join when the Pendaftaran tutup moves.
 */
export function RoundFormDialog({ round, waiting = 0, onClose, onSaved, onDeleted }: { round?: Round; waiting?: number; onClose: () => void; onSaved: (round: Round) => void; onDeleted: () => void }) {
  const qc = useQueryClient()
  const [deleting, setDeleting] = useState(false)
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: round?.name ?? '',
      registrationClosesOn: round?.registrationClosesOn ?? '',
      paymentInstructions: round?.paymentInstructions ?? '',
      ceremonyAt: toWitaInput(round?.ceremonyAt ?? null),
      location: round?.location ?? '',
    },
  })
  const save = useMutation({
    mutationFn: async (v: Values): Promise<Round | RoundUpdated> => {
      const body = { name: v.name, registrationClosesOn: v.registrationClosesOn, paymentInstructions: v.paymentInstructions, ceremonyAt: fromWitaInput(v.ceremonyAt), location: v.location || null }
      if (!round) return unwrap(await api.POST('/api/graduation-rounds', { body }))
      const original = { name: round.name, registrationClosesOn: round.registrationClosesOn, paymentInstructions: round.paymentInstructions, ceremonyAt: fromWitaInput(toWitaInput(round.ceremonyAt)), location: round.location }
      return unwrap(await api.PATCH('/api/graduation-rounds/{id}', { params: { path: { id: round.id } }, body: changedFields(original, body) }))
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['graduation'] })
      // Waiting students who join (a later Pendaftaran tutup) change their words on the student list too
      qc.invalidateQueries({ queryKey: ['students'] })
      // An edit says how many waiting students a later Pendaftaran tutup took in, so nobody is surprised to find them there
      const n = 'joined' in saved ? saved.joined : 0 // only an edit (PATCH) answers with joined
      const joined = n > 0 ? ` · ${n} mahasiswa yang menunggu masuk gelombang ini` : ''
      toast.success(round ? `${saved.name} disimpan${joined}` : `${saved.name} dibuka`)
      onSaved(saved)
      onClose()
    },
    // The ceremony's refusals (before Pendaftaran tutup, or moved to the future once it has passed) sit under their field
    onError: (e) => (e instanceof ApiError && e.code.startsWith('CEREMONY_') ? form.setError('ceremonyAt', { message: e.message }) : toast.error(e.message)),
  })
  const remove = useMutation({
    mutationFn: async () => unwrap(await api.DELETE('/api/graduation-rounds/{id}', { params: { path: { id: round!.id } } })),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['graduation'] })
      qc.invalidateQueries({ queryKey: ['students'] })
      toast.success(`${round!.name} dihapus. ${r.returned} mahasiswa kembali menunggu gelombang berikutnya${r.tidakIkutDropped ? `; ${r.tidakIkutDropped} alasan Tidak ikut dihapus` : ''}.`)
      onDeleted()
      onClose()
    },
    onError: (e) => {
      setDeleting(false)
      toast.error(e.message)
    },
  })
  const closed = !!round?.closedAt
  // Hapus gelombang: only before the ceremony; everyone in it goes back to waiting (its numbers come from the counts)
  const canDelete = !!round && (round.phase === 'pendaftaran_dibuka' || round.phase === 'pendaftaran_ditutup')
  const inRound = round ? round.counts.belum_bayar + round.counts.belum_lunas + round.counts.terdaftar + round.counts.tidak_ikut : 0
  const deadline = useWatch({ control: form.control, name: 'registrationClosesOn' })
  // The API takes everyone waiting into the open round when its Pendaftaran tutup changes to a day that hasn't passed
  const joining = !!round && !closed && waiting > 0 && !!deadline && deadline !== round.registrationClosesOn && !isPastDeadline(deadline)
  const text = (name: 'name' | 'registrationClosesOn' | 'ceremonyAt' | 'location', label: string, type = 'text', hint?: string, disabled = false) => (
    <Controller
      name={name}
      control={form.control}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name}>{label}</FieldLabel>
          <Input {...field} id={name} type={type} disabled={disabled} aria-invalid={fieldState.invalid} />
          {hint && <FieldDescription>{hint}</FieldDescription>}
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  )
  return (
    <>
    <Dialog open onOpenChange={(open) => !open && !save.isPending && !remove.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{round ? `Ubah ${round.name}` : 'Buka gelombang baru'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {text('name', 'Nama gelombang', 'text', 'Contoh: Gelombang 1 · 2027')}
            {text('registrationClosesOn', 'Pendaftaran tutup', 'date', closed ? 'Gelombang sudah ditutup: Pendaftaran tutup dan cara bayar tidak bisa diubah lagi' : 'Laporan yang masuk sampai tanggal ini ikut gelombang ini. Yang masuk setelahnya menunggu gelombang berikutnya.', closed)}
            {joining && (
              <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
                {waiting} mahasiswa yang menunggu gelombang berikutnya akan masuk gelombang ini saat disimpan.
              </p>
            )}
            <Controller
              name="paymentInstructions"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="paymentInstructions">Cara bayar</FieldLabel>
                  <textarea {...field} id="paymentInstructions" className={textareaClass} disabled={closed} aria-invalid={fieldState.invalid} />
                  <FieldDescription>Tampil di portal mahasiswa: jumlah, rekening, dan ke mana bukti bayar dikirim</FieldDescription>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            {text('ceremonyAt', 'Tanggal dan jam wisuda (WITA)', 'datetime-local', 'Boleh kosong dulu; mahasiswa melihat "diumumkan menyusul"')}
            {text('location', 'Lokasi', 'text', 'Boleh kosong dulu')}
          </FieldGroup>
          <DialogFooter className="mt-4 gap-2">
            {canDelete && (
              <Button type="button" variant="outline" className="text-destructive sm:mr-auto" disabled={save.isPending} onClick={() => setDeleting(true)}>
                Hapus gelombang
              </Button>
            )}
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {round ? 'Ubah gelombang' : 'Buka gelombang baru'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
      {deleting && round && (
        <ConfirmDialog
          title={`Hapus ${round.name}`}
          description={`${inRound} mahasiswa kembali menunggu gelombang berikutnya. ${round.counts.tidak_ikut} alasan Tidak ikut yang tercatat di gelombang ini dihapus. Tanda bayar tidak hilang.`}
          confirmLabel="Hapus gelombang"
          pending={remove.isPending}
          onConfirm={() => remove.mutate()}
          onClose={() => setDeleting(false)}
        />
      )}
    </>
  )
}
