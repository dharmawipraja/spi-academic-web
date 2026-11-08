import { CheckIcon } from 'lucide-react'
import { useMyGraduation } from '@/features/me/use-my'
import { formatWita } from '@/lib/format'
import { wisudaSteps } from '@/lib/graduation'

/** The student portal's Wisuda card: shown once a laporan is uploaded, view only, phone first */
export function WisudaCard() {
  const { data: g } = useMyGraduation()
  if (!g) return null
  const round = g.round
  if (g.status === 'sudah_diwisuda') {
    return (
      <section className="rounded-lg border p-4">
        <h2 className="font-semibold">Wisuda</h2>
        <p className="mt-1 text-sm">Selamat, kamu sudah diwisuda{round ? ` di ${round.name}` : ''}.</p>
      </section>
    )
  }
  const steps = wisudaSteps(g)
  const payNow = !g.feePaid && round && (g.status === 'belum_bayar' || g.status === 'sudah_bayar')
  return (
    <section className="rounded-lg border p-4">
      <h2 className="font-semibold">{round && g.status !== 'tidak_ikut' ? `Wisuda ${round.name}` : 'Wisuda'}</h2>
      {g.status === 'menunggu' && <p className="text-sm text-muted-foreground">Gelombang berikutnya belum dibuka</p>}
      {g.status === 'tidak_ikut' && (
        <div className="mt-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm dark:border-red-900 dark:bg-red-950">
          <p className="font-medium">Tidak ikut {round?.name}</p>
          {g.reason && <p className="text-muted-foreground">Alasan: {g.reason}</p>}
          <p className="mt-1">Kamu otomatis ikut gelombang berikutnya.{g.feePaid ? ' Pembayaranmu tetap berlaku.' : ''}</p>
        </div>
      )}
      <ol className="mt-3 space-y-3">
        {steps.map((s, i) => (
          <li key={s.label} className="flex gap-3">
            <span
              className={`flex size-6 flex-none items-center justify-center rounded-full text-xs font-medium ${s.done ? 'bg-green-600 text-white' : 'bg-muted text-muted-foreground'}`}
              aria-label={s.done ? 'Selesai' : 'Belum'}
            >
              {s.done ? <CheckIcon className="size-4" /> : i + 1}
            </span>
            <div className="min-w-0 text-sm">
              <p className="font-medium">{s.label}</p>
              {s.note && <p className="text-muted-foreground">{s.note}</p>}
              {s.label === 'Bayar biaya wisuda' && payNow && (
                <p className="mt-1 whitespace-pre-line rounded-md bg-muted p-2">{round.paymentInstructions}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
      {g.status === 'wisuda' && round && (
        <div className="mt-3 rounded-md border p-3 text-sm">
          {/* Each shows as soon as staff fill it in, the other one can still follow */}
          {round.ceremonyAt || round.location ? (
            <>
              <p className="font-medium">{round.ceremonyAt ? `${formatWita(round.ceremonyAt)} WITA` : 'Tanggal diumumkan menyusul'}</p>
              <p>{round.location ?? 'Lokasi diumumkan menyusul'}</p>
            </>
          ) : (
            <p>Tanggal dan lokasi diumumkan menyusul</p>
          )}
        </div>
      )}
    </section>
  )
}
