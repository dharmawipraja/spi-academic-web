import { Empty } from '@/components/detail-sections'
import { formatRupiah, formatWita } from '@/lib/format'
import { paymentState } from '@/lib/payment'
import { Rows, Shell } from './section-card'
import { SisaBayar } from './sisa-bayar'
import type { Student } from './student-table'

// Read-only: the figures are kasir's copy, nobody types them here
export function PaymentCard({ student: s, scope }: { student: Student; scope?: string }) {
  const state = paymentState(s)
  if (state === 'tidak_tersedia') {
    return (
      <Shell title="Pembayaran" scope={scope}>
        <div className="text-sm">
          <p>Data pembayaran tidak bisa ditampilkan</p>
          <p className="text-muted-foreground">{s.kasirSyncedAt ? 'NIM ini tidak ditemukan di kasir' : 'Kasir belum tersambung'}</p>
        </div>
      </Shell>
    )
  }
  return (
    <Shell title="Pembayaran" scope={scope}>
      <Rows
        rows={[
          { label: 'Total bayar', value: s.totalFee === null ? <span className="text-muted-foreground">Belum diisi</span> : <span className="tabular-nums">{formatRupiah(s.totalFee)}</span> },
          { label: 'Sudah dibayar', value: s.paidAmount === null ? <Empty /> : <span className="tabular-nums">{formatRupiah(s.paidAmount)}</span> },
          { label: 'Sisa bayar', value: state === 'belum_diisi' ? <Empty /> : <SisaBayar student={s} /> },
        ]}
      />
      <p className="text-xs text-muted-foreground">{s.kasirSyncedAt ? `Data dari kasir per ${formatWita(s.kasirSyncedAt)}` : 'Kasir belum tersambung; angka ini salinan terakhir'}</p>
    </Shell>
  )
}
