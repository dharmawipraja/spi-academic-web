import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Empty } from '@/components/detail-sections'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { api, unwrap } from '@/lib/api/client'
import { formatRupiah } from '@/lib/format'
import { kasirNote, lunasTickNote, paymentState } from '@/lib/payment'
import { refreshStudentViews } from '@/lib/student-views'
import { Rows, Shell } from './section-card'
import { SisaBayar } from './sisa-bayar'
import type { Student } from './student-table'

// Read-only: the figures are kasir's copy, nobody types them here. Below them, Staf Akademik's tick Lunas, dikonfirmasi
// keuangan for this program while kasir has no Total bayar (SAK-111)
export function PaymentCard({ student: s, scope, canEdit }: { student: Student; scope?: string; canEdit: boolean }) {
  const state = paymentState(s)
  return (
    <Shell title="Pembayaran" scope={scope}>
      {state === 'tidak_tersedia' || (state === 'dikonfirmasi' && s.paidAmount === null) ? (
        <div className="text-sm">
          <p>Data pembayaran tidak bisa ditampilkan</p>
          <p className="text-muted-foreground">{kasirNote(s)}</p>
        </div>
      ) : (
        <>
          <Rows
            rows={[
              { label: 'Total bayar', value: s.totalFee === null ? <span className="text-muted-foreground">Belum diisi</span> : <span className="tabular-nums">{formatRupiah(s.totalFee)}</span> },
              { label: 'Sudah dibayar', value: s.paidAmount === null ? <Empty /> : <span className="tabular-nums">{formatRupiah(s.paidAmount)}</span> },
              { label: 'Sisa bayar', value: state === 'belum_diisi' || state === 'dikonfirmasi' ? <Empty /> : <SisaBayar student={s} /> },
            ]}
          />
          <p className="text-xs text-muted-foreground">{kasirNote(s)}</p>
        </>
      )}
      <LunasTick student={s} canEdit={canEdit} />
    </Shell>
  )
}

function LunasTick({ student: s, canEdit }: { student: Student; canEdit: boolean }) {
  const qc = useQueryClient()
  const [asking, setAsking] = useState(false)
  const note = lunasTickNote(s)
  const ticked = s.lunasConfirmedAt !== null
  const save = useMutation({
    mutationFn: async (confirmed: boolean) => unwrap(await api.PUT('/api/students/{id}/lunas-confirmed', { params: { path: { id: s.id } }, body: { confirmed } })),
    onSuccess: (_, confirmed) => {
      void refreshStudentViews(qc)
      toast.success(confirmed ? `Biaya kuliah ${s.name} ditandai lunas, dikonfirmasi keuangan` : `Centang lunas ${s.name} dihapus`)
      setAsking(false)
    },
    onError: (e) => toast.error(e.message),
  })
  if (note === null) return null
  const level = s.level.toUpperCase()
  return (
    <div className="flex flex-col gap-2 border-t pt-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={ticked && s.totalFee === null ? 'font-medium text-green-700 dark:text-green-400' : 'font-medium'}>
          {ticked ? `Lunas, dikonfirmasi keuangan (${level})` : `Belum dikonfirmasi lunas (${level})`}
        </span>
        {canEdit && (ticked || s.totalFee === null) && (
          <Button size="sm" variant="outline" onClick={() => setAsking(true)}>
            {ticked ? 'Hapus centang' : 'Tandai lunas'}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{note}</p>
      {asking && (
        <ConfirmDialog
          title={ticked ? 'Hapus centang lunas?' : 'Tandai biaya kuliah lunas?'}
          description={ticked
            ? `Biaya kuliah ${s.name} (${level}) tidak lagi dihitung lunas. Yang sudah Lulus tetap Lulus, tapi wisudanya menunggu lunas lagi.`
            : `Tandai hanya setelah keuangan mengonfirmasi biaya kuliah ${s.name} (${level}) sudah lunas. Luluskan dan wisuda menghitungnya lunas sampai kasir mencatat Total bayar. Siapa yang mencentang tercatat di riwayat.`}
          confirmLabel={ticked ? 'Hapus centang' : 'Tandai lunas'}
          pending={save.isPending}
          onConfirm={() => save.mutate(!ticked)}
          onClose={() => setAsking(false)}
        />
      )}
    </div>
  )
}
