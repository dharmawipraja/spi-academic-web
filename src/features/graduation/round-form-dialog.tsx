import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { api, unwrap } from '@/lib/api/client'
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

const textareaClass = 'min-h-24 w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50'

/**
 * "+ Gelombang baru" without `round`; Ubah with one. The date and location can stay empty (TBA). A closed round keeps its
 * Pendaftaran tutup and cara bayar. `waiting`: how many students wait for the next round, who all join when the Pendaftaran tutup moves.
 */
export function RoundFormDialog({ round, waiting = 0, onClose, onSaved }: { round?: Round; waiting?: number; onClose: () => void; onSaved: (round: Round) => void }) {
  const qc = useQueryClient()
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
    mutationFn: async (v: Values) => {
      const body = { name: v.name, registrationClosesOn: v.registrationClosesOn, paymentInstructions: v.paymentInstructions, ceremonyAt: fromWitaInput(v.ceremonyAt), location: v.location || null }
      if (!round) return unwrap(await api.POST('/api/graduation-rounds', { body }))
      const original = { name: round.name, registrationClosesOn: round.registrationClosesOn, paymentInstructions: round.paymentInstructions, ceremonyAt: fromWitaInput(toWitaInput(round.ceremonyAt)), location: round.location }
      return unwrap(await api.PATCH('/api/graduation-rounds/{id}', { params: { path: { id: round.id } }, body: changedFields(original, body) }))
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['graduation'] })
      // An edit says how many waiting students a later Pendaftaran tutup took in, so nobody is surprised to find them there
      const n = (saved as { joined?: number }).joined ?? 0 // only an edit (PATCH) answers with joined
      const joined = n > 0 ? ` · ${n} mahasiswa yang menunggu masuk gelombang ini` : ''
      toast.success(round ? `${saved.name} disimpan${joined}` : `${saved.name} dibuka`)
      onSaved(saved)
      onClose()
    },
    onError: (e) => toast.error(e.message),
  })
  const closed = !!round?.closedAt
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
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{round ? `Ubah ${round.name}` : 'Gelombang wisuda baru'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            {text('name', 'Nama gelombang', 'text', 'Contoh: Gelombang 1 · 2027')}
            {text('registrationClosesOn', 'Pendaftaran tutup', 'date', closed ? 'Gelombang sudah ditutup: Pendaftaran tutup dan cara bayar tidak bisa diubah lagi' : 'Laporan yang diunggah setelah tanggal ini masuk gelombang berikutnya', closed)}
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
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" disabled={save.isPending}>
              Simpan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
