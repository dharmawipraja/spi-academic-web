import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Empty } from '@/components/detail-sections'
import { formatRupiah, formatWita } from '@/lib/format'
import { type PaymentInput, type PaymentValues, changedFields, paymentSchema, toPayment } from '@/lib/student-form'
import { type CardProps, CardForm, Rows, SectionCard } from './section-card'
import { SisaBayar } from './sisa-bayar'
import { PaymentFields } from './student-fields'
import type { Student } from './student-table'
import { placeError, useStudentPatch } from './use-student-patch'

type Props = CardProps & { scope?: string }
const FIELDS = Object.keys(paymentSchema.shape)

// Blank means belum diisi
const valuesOf = (s: Student): PaymentInput => ({ totalFee: s.totalFee == null ? '' : String(s.totalFee), paidAmount: s.paidAmount == null ? '' : String(s.paidAmount) })
const toApi = (v: PaymentInput) => toPayment(v.totalFee, v.paidAmount)

export function PaymentCard(p: Props) {
  if (p.editing) return <PaymentForm {...p} />
  const s = p.student
  return (
    <SectionCard title="Pembayaran" editLabel="Ubah pembayaran" scope={p.scope} locked={p.locked} onEdit={p.onEdit}>
      <Rows
        rows={[
          { label: 'Total bayar', value: s.totalFee === null ? <span className="text-muted-foreground">Belum diisi</span> : <span className="tabular-nums">{formatRupiah(s.totalFee)}</span> },
          { label: 'Sudah dibayar', value: s.paidAmount === null ? <Empty /> : <span className="tabular-nums">{formatRupiah(s.paidAmount)}</span> },
          { label: 'Sisa bayar', value: s.totalFee === null ? <Empty /> : <SisaBayar student={s} /> },
        ]}
      />
      {s.balanceUpdatedAt && (
        <p className="text-xs text-muted-foreground">
          Diubah {formatWita(s.balanceUpdatedAt)}
          {s.balanceUpdatedBy && ` oleh ${s.balanceUpdatedBy.name}`}
        </p>
      )}
    </SectionCard>
  )
}

function PaymentForm(p: Props) {
  // Taken once per Ubah: the save sends only what changed from what staff saw, so a colleague's change in between stays
  const [defaults] = useState(() => valuesOf(p.student))
  const form = useForm<PaymentInput, unknown, PaymentValues>({ resolver: zodResolver(paymentSchema), defaultValues: defaults })
  const patch = useStudentPatch(p.student.id)
  const [error, setError] = useState<string>()
  const submit = async (v: PaymentValues) => {
    setError(undefined)
    const body = changedFields(toApi(defaults), toApi(v))
    if (Object.keys(body).length === 0) return p.onDone()
    try {
      const saved = await patch.mutateAsync(body)
      toast.success(`Pembayaran ${saved.name} disimpan`)
      p.onDone()
    } catch (e) {
      setError(placeError(e, form, FIELDS))
    }
  }
  return (
    <CardForm title="Pembayaran" scope={p.scope} form={form} submitLabel="Simpan pembayaran" pending={patch.isPending} error={error} onSubmit={submit} onCancel={p.onDone} onDirty={p.onDirty}>
      <PaymentFields stamp={p.student} />
    </CardForm>
  )
}
